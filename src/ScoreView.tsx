import { useEffect, useMemo, useRef, useState } from 'react';
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { addNoteNames } from './scoreNames';
import { circleNotes, noteHeads, type NoteHit } from './circles';
import { parseMusicXml } from './score';

const EPS = 1e-3; // beats

interface Props {
  xml: string;
  /** Quarter-note beat to mark with the cursor; null or undefined hides the cursor. */
  highlightBeat?: number | null;
  /** Called with the note whose head is clicked (the nearest one); without it the score is only shown. */
  onPick?: (hit: NoteHit | null) => void;
  /** The note being edited, marked on the score. */
  selected?: NoteHit | null;
}

/** Draws a MusicXML score. The renderer is large, so it loads only when a score is opened. */
export function ScoreView({ xml, highlightBeat, onPick, selected }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [showNames, setShowNames] = useState(false);
  const shownXml = useMemo(() => (showNames ? addNoteNames(xml) : xml), [xml, showNames]);
  const circled = useMemo(() => {
    try {
      return parseMusicXml(xml).notes.filter((n) => n.circled);
    } catch {
      return [];
    }
  }, [xml]);

  // draw the circles after the score, and again whenever the renderer redraws it (a resize does)
  useEffect(() => {
    const el = container.current;
    const osmd = osmdRef.current;
    if (!el || !osmd || state !== 'ready' || (circled.length === 0 && !selected)) return;
    el.querySelectorAll('.note-selected').forEach((n) => n.remove()); // the picked note may have changed
    const draw = () => circleNotes(el, osmd, circled, selected);
    draw();
    const watch = new MutationObserver(draw);
    watch.observe(el, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [state, circled, selected]);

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
    if (!el) return;
    let cancelled = false;
    let osmd: OpenSheetMusicDisplay | undefined;
    setState('loading');

    (async () => {
      try {
        const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay');
        if (cancelled) return;
        osmd = new OpenSheetMusicDisplay(el, { autoResize: true, drawTitle: true, backend: 'svg', followCursor: false, autoBeam: true, fingeringPosition: 'above' });
        await osmd.load(shownXml);
        if (cancelled) return;
        osmd.render();
        osmdRef.current = osmd;
        setState('ready');
      } catch {
        if (!cancelled) setState('error');
      }
    })();

    return () => {
      cancelled = true;
      osmdRef.current = null;
      try {
        osmd?.dispose();
      } catch {
        /* the renderer may not have finished loading; nothing to free */
      }
      el.replaceChildren();
    };
  }, [shownXml]);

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
      if (box && (box.top < 90 || box.bottom > window.innerHeight - 90)) {
        window.scrollBy({ top: box.top - window.innerHeight / 3, behavior: 'smooth' });
      }
    } catch {
      /* the cursor is a visual aid only; practice still works without it */
    }
  }, [highlightBeat, state]);

  return (
    <div>
      <label>
        <input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.target.checked)} /> arată numele notelor
        (Do, Re, Mi…)
      </label>
      {state === 'loading' && <p className="msg">Se desenează partitura…</p>}
      {state === 'error' && <p className="msg error">Nu am putut desena partitura. Notele au fost totuși citite.</p>}
      <div ref={container} className={`score-canvas${onPick ? ' editable' : ''}`} onClick={pick} />
    </div>
  );
}
