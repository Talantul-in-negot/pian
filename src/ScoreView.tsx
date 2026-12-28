import { useEffect, useMemo, useRef, useState } from 'react';
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { addNoteNames } from './scoreNames';
import { arcsIn, circleKeys, circleNotes, lineNotes, naturalNotes, drawArcs, keepFlags, noteHeads, type NoteHit } from './circles';
import { parseMusicXml } from './score';

const EPS = 1e-3; // beats
/** A score with the printed sheet's rows is drawn at least this wide; a narrower screen swipes across it. */
const ROWS_MIN_WIDTH = 900;

/** Draw with the largest size at which every row printed on the sheet stays one row (never below half size). */
function renderInRows(osmd: OpenSheetMusicDisplay, rows: number): void {
  osmd.zoom = 1;
  osmd.render();
  while (rows > 1 && osmd.zoom > 0.5 && (osmd.GraphicSheet.MusicPages[0]?.MusicSystems.length ?? rows) > rows) {
    osmd.zoom = Math.round((osmd.zoom - 0.05) * 100) / 100;
    osmd.render();
  }
}

interface Props {
  xml: string;
  /** Quarter-note beat to mark with the cursor; null or undefined hides the cursor. */
  highlightBeat?: number | null;
  /** Called with the note whose head is clicked (the nearest one); without it the score is only shown. */
  onPick?: (hit: NoteHit | null) => void;
  /** The note being edited, marked on the score. */
  selected?: NoteHit | null;
}

const canObserve = typeof IntersectionObserver !== 'undefined';

/**
 * Draws a MusicXML score. The renderer is large and slow to start, so it waits until the score is about to be seen:
 * on a phone the score is two screens below the list of pieces.
 */
export function ScoreView({ xml, highlightBeat, onPick, selected }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [showNames, setShowNames] = useState(false);
  const [near, setNear] = useState(!canObserve);
  const shownXml = useMemo(() => (showNames ? addNoteNames(xml) : xml), [xml, showNames]);
  const signed = useMemo(() => {
    try {
      return parseMusicXml(xml).notes.filter((n) => n.circled || n.lined || n.natural);
    } catch {
      return [];
    }
  }, [xml]);

  const circledKey = xml.includes('<!--circled-key-->');
  const arcs = useMemo(() => arcsIn(xml), [xml]);
  const printedRows = xml.includes('new-system="yes"');

  useEffect(() => {
    if (near || !container.current) return;
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '600px 0px' });
    seen.observe(container.current);
    // later, on a quiet page, only fetch the renderer, so the score can be drawn without internet too
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    const timer = saveData ? undefined : setTimeout(() => void import('opensheetmusicdisplay').catch(() => undefined), 8000);
    return () => {
      seen.disconnect();
      clearTimeout(timer);
    };
  }, [near]);

  // practice has started: the cursor needs the score, wherever the page is scrolled
  useEffect(() => {
    if (highlightBeat != null) setNear(true);
  }, [highlightBeat]);

  // draw the circles and arcs after the score, and again whenever the renderer redraws it (a resize does)
  useEffect(() => {
    const el = container.current;
    const osmd = osmdRef.current;
    if (!el || !osmd || state !== 'ready' || (signed.length === 0 && !selected && !circledKey && arcs.length === 0)) return;
    el.querySelectorAll('.note-selected').forEach((n) => n.remove()); // the picked note may have changed
    const draw = () => {
      drawArcs(el, osmd, arcs);
      circleNotes(el, osmd, signed.filter((n) => n.circled), selected);
      naturalNotes(el, osmd, signed.filter((n) => n.natural));
      lineNotes(el, osmd, signed.filter((n) => n.lined));
      if (circledKey) circleKeys(el, osmd);
    };
    draw();
    const watch = new MutationObserver(draw);
    watch.observe(el, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [state, signed, circledKey, arcs, selected]);

  /** The note head nearest to a click, within a finger's width. */
  function pick(e: React.MouseEvent) {
    const osmd = osmdRef.current;
    if (!onPick || !osmd || state !== 'ready') return;
    let best: NoteHit | null = null;
    let distance = 24;
    for (const head of noteHeads(osmd)) {
      const r = head.el.getBoundingClientRect();
      const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      if (d < distance) {
        distance = d;
        best = { beat: head.beat, staff: head.staff, midi: head.midi };
      }
    }
    onPick(best); // null: a click away from any note
  }

  useEffect(() => {
    const el = container.current;
    if (!el || !near) return;
    let cancelled = false;
    let osmd: OpenSheetMusicDisplay | undefined;
    let resize: ResizeObserver | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setState('loading');
    el.style.minWidth = shownXml.includes('new-system="yes"') ? `${ROWS_MIN_WIDTH}px` : '';

    (async () => {
      try {
        const library = await import('opensheetmusicdisplay');
        const { OpenSheetMusicDisplay } = library;
        if (cancelled) return;
        // in 4/4 four eighths that fill half a bar share one beam, as on the printed sheet
        const common = /<beats>4<\/beats>\s*<beat-type>4<\/beat-type>/.test(shownXml);
        osmd = new OpenSheetMusicDisplay(el, { ...(common && { autoBeamOptions: { groups: [[2, 4]] as [number[]] } }), autoResize: false, drawTitle: true, backend: 'svg', followCursor: false, autoBeam: true, fingeringPosition: 'above', newSystemFromXML: true });
        osmd.EngravingRules.SlurPlacementAtStems = true; // an arc clears the beam of eighths instead of cutting it
        keepFlags(library, osmd, arcsIn(shownXml));
        // long arcs bowing into the gap from both staves need room there, or they cross
        const long = arcsIn(shownXml).filter((arc) => arc.to - arc.from >= 4);
        if (long.some((arc) => arc.staff === 1 && !arc.above) && long.some((arc) => arc.staff === 2 && arc.above)) osmd.EngravingRules.MinSkyBottomDistBetweenStaves = 6;
        await osmd.load(shownXml);
        if (cancelled) return;
        const rows = (shownXml.match(/new-system="yes"/g)?.length ?? 0) + 1;
        const renderer = osmd;
        renderInRows(renderer, rows);
        let width = el.clientWidth;
        resize = new ResizeObserver(() => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            if (el.clientWidth === width) return;
            width = el.clientWidth;
            renderInRows(renderer, rows);
          }, 250);
        });
        resize.observe(el);
        osmdRef.current = osmd;
        setState('ready');
      } catch {
        if (!cancelled) setState('error');
      }
    })();

    return () => {
      cancelled = true;
      resize?.disconnect();
      clearTimeout(timer);
      osmdRef.current = null;
      try {
        osmd?.dispose();
      } catch {
        /* the renderer may not have finished loading; nothing to free */
      }
      el.replaceChildren();
    };
  }, [shownXml, near]);

  // Move the cursor to the step being played. The cursor visits the score in playback order,
  // but CurrentSourceTimestamp is the position as written, which is what the note list uses.
  useEffect(() => {
    const osmd = osmdRef.current;
    if (state !== 'ready' || !osmd) return;
    try {
      const cursor = osmd.cursor;
      if (highlightBeat == null) {
        cursor.hide();
        return;
      }
      const iterator = cursor.Iterator;
      const beat = () => iterator.CurrentSourceTimestamp.RealValue * 4; // whole notes to quarter beats
      cursor.show();
      if (beat() > highlightBeat + EPS) cursor.reset();
      while (!iterator.EndReached && beat() < highlightBeat - EPS) cursor.next();
      // keep the cursor in view, but only scroll when it has left the screen (not on every note), and gently
      const box = cursor.cursorElement?.getBoundingClientRect();
      const view = container.current?.parentElement;
      const seen = view?.getBoundingClientRect();
      if (box && view && seen && (box.left < seen.left + 16 || box.right > seen.right - 48)) {
        view.scrollBy({ left: box.left - seen.left - seen.width / 4, behavior: 'smooth' });
      }
      if (box && (box.top < 90 || box.bottom > window.innerHeight - 90)) {
        window.scrollBy({ top: box.top - window.innerHeight / 3, behavior: 'smooth' });
      }
    } catch {
      /* the cursor is a visual aid only; practice still works without it */
    }
  }, [highlightBeat, state]);

  // before printing (the button, or Ctrl+P): the whole score goes on one sheet, unless that would make it too small to read
  useEffect(() => {
    const fit = () => {
      const box = container.current?.querySelector('svg')?.getBoundingClientRect();
      container.current?.classList.toggle('one-sheet', !!box && box.height < box.width * 2.3);
    };
    window.addEventListener('beforeprint', fit);
    return () => window.removeEventListener('beforeprint', fit);
  }, []);

  return (
    <div>
      <label>
        <input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.target.checked)} /> arată numele notelor
        (Do, Re, Mi…)
      </label>
      <button type="button" className="secondary print-button" disabled={state !== 'ready'} onClick={() => window.print()}>
        Tipărește partitura
      </button>
      {state === 'loading' && <p className="msg">Se desenează partitura…</p>}
      {state === 'error' && <p className="msg error">Nu am putut desena partitura. Notele au fost totuși citite.</p>}
      {printedRows && <p className="hint swipe-hint">Glisează partitura la stânga sau la dreapta ca s-o vezi toată.</p>}
      <div className={`score-canvas${onPick ? ' editable' : ''}`} onClick={pick}>
        <div ref={container} />
      </div>
    </div>
  );
}
