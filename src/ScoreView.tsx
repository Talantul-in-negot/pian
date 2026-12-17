import { useEffect, useRef, useState } from 'react';
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';

const EPS = 1e-3; // beats

interface Props {
  xml: string;
  /** Quarter-note beat to mark with the cursor; null or undefined hides the cursor. */
  highlightBeat?: number | null;
}

/** Draws a MusicXML score. The renderer is large, so it loads only when a score is opened. */
export function ScoreView({ xml, highlightBeat }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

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
        osmd = new OpenSheetMusicDisplay(el, { autoResize: true, drawTitle: true, backend: 'svg' });
        await osmd.load(xml);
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
  }, [xml]);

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
    } catch {
      /* the cursor is a visual aid only; practice still works without it */
    }
  }, [highlightBeat, state]);

  return (
    <div>
      {state === 'loading' && <p className="msg">Se desenează partitura…</p>}
      {state === 'error' && <p className="msg error">Nu am putut desena partitura. Notele au fost totuși citite.</p>}
      <div ref={container} className="score-canvas" />
    </div>
  );
}
