import { useEffect, useRef, useState } from 'react';
import { buildPieceXml, firstBarNumber, type PieceSpec } from './curriculum';
import { removeNote, removeRest, restToNote, setAccidental, setArc, setFinger, setLength, setLine, setLyrics, setMark, transposeNote, type Length, type timedNotes } from './noteInput';
import type { Edit } from './pieceEdits';

const LENGTHS: { id: Length; label: string }[] = [
  { id: 'w', label: 'întreagă' },
  { id: 'h', label: 'doime' },
  { id: 'q', label: 'pătrime' },
  { id: 'e', label: 'optime' },
  { id: 's', label: '16-ime' },
];

export type Picked = ReturnType<typeof timedNotes>[number] & { hand: 'rh' | 'lh'; rest?: boolean };

interface Props {
  spec: PieceSpec;
  note: Picked;
  /** The editor holds text that is not applied: a change from here would throw it away. */
  unsaved: boolean;
  /** Waiting for the click on the last note of a section to circle. */
  choosingEnd: boolean;
  /** Circle a section on both staves, not only in this hand. */
  bothHands: boolean;
  onBothHands: (on: boolean) => void;
  onCircleBar: () => void;
  onChooseEnd: (on: boolean) => void;
  onApply: (edit: Edit) => void;
  onClose: () => void;
}

/** The note clicked on the score: its finger, length, pitch and circle, each shown on the score as soon as it is chosen. */
export function NotePopup({ spec, note, unsaved, choosingEnd, bothHands, onBothHands, onCircleBar, onChooseEnd, onApply, onClose }: Props) {
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // a click anywhere else on the page, or Escape, closes the panel; clicks on the score are handled by the score itself
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const target = e.target as Element;
      if (!box.current?.contains(target) && !target.closest?.('.score-canvas')) close.current();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  const text = (note.hand === 'rh' ? spec.rh : spec.lh) ?? '';
  const token = text.split('|').join(' ').split(/\s+/).filter(Boolean)[tokenIndex()] ?? '';
  const value = token.replace(/^([A-G][#b]?\d|r)/, '');
  const length = (/[whqes]/.exec(value)?.[0] ?? 'q') as Length;
  const dotted = value.startsWith(`${length}.`);

  function tokenIndex() {
    const all = ((note.hand === 'rh' ? spec.rh : spec.lh) ?? '').split('|').map((b) => b.trim()).filter(Boolean);
    return all.slice(0, note.bar).reduce((n, b) => n + b.split(/\s+/).length, 0) + note.token;
  }

  const under = spec.lyrics?.[`${note.hand}:${note.start}`] ?? [];
  const writeUnder = (row: number, typed: string) => {
    if (typed.trim() === (under[row] ?? '')) return;
    if (unsaved) return change((t) => t); // shows why nothing can be changed now
    onApply({ rh: spec.rh, lh: spec.lh, tempo: spec.tempo, lyrics: setLyrics(spec.lyrics ?? {}, note.hand, text, note.start, row, typed) });
  };

  function change(make: (t: string) => string) {
    if (unsaved) {
      setError('Ai ceva scris și neaplicat în „Modifică piesa”. Apasă acolo „Aplică” sau „Renunță la ce n-am aplicat”, apoi încearcă din nou.');
      return;
    }
    try {
      const next = make(text);
      const edit: Edit = {
        rh: note.hand === 'rh' ? next : spec.rh,
        lh: note.hand === 'lh' ? next : spec.lh,
        tempo: spec.tempo,
      };
      buildPieceXml({ ...spec, ...edit }); // throws, with the measure, if a bar does not add up
      setError(null);
      onApply(edit);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nota nu poate fi schimbată.');
    }
  }

  return (
    <div ref={box} className="note-popup" role="dialog" aria-label="Modifică nota">
      <div className="practice-row">
        <b>
          {note.rest ? 'Pauză' : note.name} · măsura {note.bar + firstBarNumber(spec.rh, spec.time)} · mâna {note.hand === 'rh' ? 'dreaptă' : 'stângă'}
        </b>
        <button className="secondary" onClick={onClose}>
          Închide
        </button>
      </div>
      {!note.rest && (
      <div className="practice-row">
        Degetul:
        {['1', '2', '3', '4', '5'].map((f) => (
          <button key={f} className="chip" aria-pressed={note.finger?.[0] === f} onClick={() => change((t) => setFinger(t, note, f + (note.finger?.slice(1) ?? ''), note.circled))}>
            {f}
          </button>
        ))}
        <button className="chip" disabled={!note.finger} aria-pressed={note.circled} onClick={() => change((t) => setFinger(t, note, note.finger, !note.circled))}>
          ○ cifra
        </button>
        <button className="chip" disabled={!note.finger} onClick={() => change((t) => setFinger(t, note, null))}>
          șterge cifra
        </button>
        {note.finger && (
          <>
            <span>și dedesubt:</span>
            {['1', '2', '3', '4', '5'].map((f) => (
              <button
                key={f}
                className="chip"
                aria-label={`al doilea deget ${f}`}
                aria-pressed={note.finger![1] === f}
                onClick={() => change((t) => setFinger(t, note, note.finger![0] + (note.finger![1] === f ? '' : f), note.circled))}
              >
                {f}
              </button>
            ))}
          </>
        )}
        <button className="chip" aria-pressed={note.marked} onClick={() => change((t) => setMark(t, note, !note.marked))}>
          ○ încercuiește nota
        </button>
        <button className="chip" aria-pressed={note.lined} onClick={() => change((t) => setLine(t, note, !note.lined))}>
          │ linie deasupra
        </button>
      </div>
      )}
      {!note.rest && (
      <div className="practice-row">
        Mai multe note:
        <button className="chip" onClick={() => (unsaved ? change((t) => t) : onCircleBar())}>
          ○ toată măsura
        </button>
        <button className="chip" aria-pressed={choosingEnd} onClick={() => onChooseEnd(!choosingEnd)}>
          ○ de aici până la…
        </button>
        <button className="chip" aria-pressed={bothHands} onClick={() => onBothHands(!bothHands)}>
          sus și jos
        </button>
        {choosingEnd && <span>acum apasă pe ultima notă din secțiune</span>}
      </div>
      )}
      {!note.rest && (
      <div className="practice-row">
        Text sub notă:
        {[0, 1, 2, 3].map((row) => (
          <input
            key={`${note.start}:${row}:${under[row] ?? ''}`}
            className="syllable"
            aria-label={`Text sub notă, rândul ${row + 1}`}
            placeholder={`rândul ${row + 1}`}
            defaultValue={under[row] ?? ''}
            onBlur={(e) => writeUnder(row, e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && writeUnder(row, e.currentTarget.value)}
          />
        ))}
        <span className="hint">Scrie o silabă sau un vers întreg (cu spații ori cratime) și apasă Enter: se așază pe notele următoare.</span>
      </div>
      )}
      {!note.rest && (
      <div className="practice-row">
        Arc de la nota aceasta:
        {([['s', '⌒ deasupra'], ['j', '‿ dedesubt']] as const).map(([side, label]) => (
          <button key={side} className="chip" aria-pressed={note.arc === side} onClick={() => change((t) => setArc(t, note, note.arc === side ? null : side, note.span))}>
            {label}
          </button>
        ))}
        {note.arc && (
          <>
            <span>peste {note.span + 1} note</span>
            <button className="chip" disabled={note.span <= 1} onClick={() => change((t) => setArc(t, note, note.arc, note.span - 1))}>
              − mai scurt
            </button>
            <button className="chip" onClick={() => change((t) => setArc(t, note, note.arc, note.span + 1))}>
              + mai lung
            </button>
          </>
        )}
      </div>
      )}
      <div className="practice-row">
        Valoare:
        {LENGTHS.map((l) => (
          <button key={l.id} className="chip" aria-pressed={length === l.id} onClick={() => change((t) => setLength(t, note, l.id, false))}>
            {l.label}
          </button>
        ))}
        <button className="chip" aria-pressed={dotted} onClick={() => change((t) => setLength(t, note, length, !dotted))}>
          cu punct
        </button>
      </div>
      {note.rest ? (
        <div className="practice-row">
          <button className="chip" onClick={() => change((t) => restToNote(t, note, note.hand === 'rh' ? 'B4' : 'D3'))}>
            pune notă aici
          </button>
          <button
            className="chip"
            onClick={() => {
              change((t) => removeRest(t, note));
            }}
          >
            scoate pauza
          </button>
        </div>
      ) : (
      <div className="practice-row">
        Nota:
        {(
          [
            ['#', '♯ diez'],
            ['b', '♭ bemol'],
            ['', '♮ becar'],
          ] as const
        ).map(([accidental, label]) => (
          <button key={label} className="chip" aria-pressed={(note.name[1] === '#' || note.name[1] === 'b' ? note.name[1] : '') === accidental} onClick={() => change((t) => setAccidental(t, note, accidental, spec.fifths ?? 0))}>
            {label}
          </button>
        ))}
        <button className="chip" onClick={() => change((t) => transposeNote(t, note, 1, spec.fifths ?? 0))}>▲ mai sus</button>
        <button className="chip" onClick={() => change((t) => transposeNote(t, note, -1, spec.fifths ?? 0))}>▼ mai jos</button>
        <button className="chip" onClick={() => change((t) => transposeNote(t, note, 12, spec.fifths ?? 0))}>octava ↑</button>
        <button className="chip" onClick={() => change((t) => transposeNote(t, note, -12, spec.fifths ?? 0))}>octava ↓</button>
        <button className="chip" onClick={() => change((t) => removeNote(t, note))}>
          pune pauză în loc
        </button>
      </div>
      )}
      {error && (
        <p className="msg error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
