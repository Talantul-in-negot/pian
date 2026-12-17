import { useMemo, useState } from 'react';
import { PracticePanel } from './PracticePanel';
import type { Result } from './progress';
import { RhythmPanel } from './RhythmPanel';
import { measureNumbers, sliceMeasures, type Score } from './score';
import type { MidiApi } from './useMidi';

interface Props {
  /** Changes with the piece, so the panels start fresh. */
  scoreKey: string;
  score: Score;
  midi: MidiApi;
  onBeat: (beat: number | null) => void;
  onResult?: (result: Result) => void;
}

/** The choice between the two ways of practising, the passage to practise, and the panel for the one chosen. */
export function PracticeArea({ scoreKey, score, midi, onBeat, onResult }: Props) {
  const [mode, setMode] = useState<'wait' | 'tempo'>('wait');
  const measures = useMemo(() => measureNumbers(score), [score]);
  const first = measures[0] ?? 1;
  const last = measures[measures.length - 1] ?? 1;
  const [range, setRange] = useState<[number, number] | null>(null); // null = the whole piece
  const [from, to] = range ?? [first, last];
  // a passage is practised like a piece of its own, but earns no stars: they are for the whole piece
  const part = useMemo(() => (range ? sliceMeasures(score, from, to) : score), [score, range, from, to]);
  // the passage starts at beat 0 for the practice, but the score view shows the whole piece
  const origin = useMemo(() => (range ? Math.min(...score.notes.filter((n) => n.measure >= from && n.measure <= to).map((n) => n.start)) : 0), [score, range, from, to]);
  const beat = (b: number | null) => onBeat(b === null ? null : b + origin);
  const key = `${scoreKey}:${range ? `${from}-${to}` : 'all'}`;

  const choose = (a: number, b: number) => {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    setRange(lo === first && hi === last ? null : [lo, hi]);
    onBeat(null);
  };

  return (
    <>
      {measures.length > 1 && (
        <div className="practice-row" role="group" aria-label="Pasaj de exersat">
          <label>
            Exersez măsurile de la{' '}
            <select value={from} onChange={(e) => choose(Number(e.target.value), to)}>
              {measures.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label>
            până la{' '}
            <select value={to} onChange={(e) => choose(from, Number(e.target.value))}>
              {measures.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          {range && (
            <>
              <span className="hint">Doar un pasaj: nu dă stele.</span>
              <button className="secondary" onClick={() => choose(first, last)}>
                Toată piesa
              </button>
            </>
          )}
        </div>
      )}
      <div className="tabs" role="group" aria-label="Mod de exersare">
        <button aria-pressed={mode === 'wait'} onClick={() => setMode('wait')}>
          Aștept notele (fără grabă)
        </button>
        <button aria-pressed={mode === 'tempo'} onClick={() => setMode('tempo')}>
          Cu tempo și ritm
        </button>
      </div>
      {mode === 'wait' ? (
        <PracticePanel key={`wait-${key}`} score={part} midi={midi} onBeat={beat} onResult={range ? undefined : onResult} />
      ) : (
        <RhythmPanel key={`tempo-${key}`} score={part} midi={midi} onBeat={beat} onResult={range ? undefined : onResult} />
      )}
    </>
  );
}
