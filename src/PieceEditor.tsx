import { useEffect, useState } from 'react';
import { buildPieceXml, type PieceSpec } from './curriculum';
import { MAX_TEMPO, MIN_TEMPO, type Edit } from './pieceEdits';

interface Props {
  /** The piece as it is now (with any earlier edit). */
  spec: PieceSpec;
  edited: boolean;
  onApply: (edit: Edit) => void;
  onReset: () => void;
}

/** Lets the learner change a piece's notes and tempo, in the same notation the pieces are written in. */
export function PieceEditor({ spec, edited, onApply, onReset }: Props) {
  const [open, setOpen] = useState(false);
  const [rh, setRh] = useState(spec.rh);
  const [lh, setLh] = useState(spec.lh ?? '');
  const [tempo, setTempo] = useState(String(spec.tempo));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRh(spec.rh);
    setLh(spec.lh ?? '');
    setTempo(String(spec.tempo));
    setError(null);
  }, [spec.rh, spec.lh, spec.tempo]);

  function apply() {
    const bpm = Math.round(Number(tempo));
    if (!Number.isFinite(bpm) || bpm < MIN_TEMPO || bpm > MAX_TEMPO) {
      setError(`Tempoul trebuie să fie între ${MIN_TEMPO} și ${MAX_TEMPO}.`);
      return;
    }
    const edit: Edit = { rh: rh.trim(), lh: lh.trim() || undefined, tempo: bpm };
    try {
      buildPieceXml({ ...spec, ...edit }); // throws, with the measure, if a bar does not add up
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Piesa nu poate fi construită.');
      return;
    }
    setError(null);
    onApply(edit);
  }

  if (!open) {
    return (
      <p>
        <button className="secondary" onClick={() => setOpen(true)}>
          Modifică piesa{edited ? ' (modificată)' : ''}
        </button>
      </p>
    );
  }

  return (
    <section className="editor" aria-label="Modifică piesa">
      <p className="hint">
        Note: litera, <code>#</code> sau <code>b</code>, octava (<code>C4</code> = do din mijloc) și durata{' '}
        <code>w</code> <code>h</code> <code>q</code> <code>e</code> <code>s</code> (întreagă, doime, pătrime, optime, șaisprezecime); un punct adaugă
        jumătate. Pauză: <code>rq</code>. Acord: <code>C3h+G3h</code>. Măsurile se despart cu <code>|</code> și fiecare
        trebuie să aibă exact timpii măsurii. Mâna stângă are același număr de măsuri ca dreapta.
      </p>
      <label>
        Mâna dreaptă
        <textarea value={rh} onChange={(e) => setRh(e.target.value)} rows={6} spellCheck={false} />
      </label>
      <label>
        Mâna stângă (poate rămâne goală)
        <textarea value={lh} onChange={(e) => setLh(e.target.value)} rows={4} spellCheck={false} />
      </label>
      <div className="practice-row">
        <label>
          Tempo{' '}
          <input type="number" min={MIN_TEMPO} max={MAX_TEMPO} value={tempo} onChange={(e) => setTempo(e.target.value)} />
        </label>
        <button className="primary" onClick={apply}>
          Aplică
        </button>
        {edited && (
          <button className="secondary" onClick={onReset}>
            Înapoi la original
          </button>
        )}
        <button className="secondary" onClick={() => setOpen(false)}>
          Închide
        </button>
      </div>
      {error && (
        <p className="msg error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
