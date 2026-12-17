import { useEffect, useRef, useState } from 'react';
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';

/** Draws a MusicXML score. The renderer is large, so it loads only when a score is opened. */
export function ScoreView({ xml }: { xml: string }) {
  const container = useRef<HTMLDivElement>(null);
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
        setState('ready');
      } catch {
        if (!cancelled) setState('error');
      }
    })();

    return () => {
      cancelled = true;
      try {
        osmd?.dispose();
      } catch {
        /* the renderer may not have finished loading; nothing to free */
      }
      el.replaceChildren();
    };
  }, [xml]);

  return (
    <div>
      {state === 'loading' && <p className="msg">Se desenează partitura…</p>}
      {state === 'error' && <p className="msg error">Nu am putut desena partitura. Notele au fost totuși citite.</p>}
      <div ref={container} className="score-canvas" />
    </div>
  );
}
