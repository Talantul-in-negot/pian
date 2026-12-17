import { useState } from 'react';
import { PracticePanel } from './PracticePanel';
import type { Result } from './progress';
import { RhythmPanel } from './RhythmPanel';
import type { Score } from './score';
import type { MidiApi } from './useMidi';

interface Props {
  /** Changes with the piece, so the panels start fresh. */
  scoreKey: string;
  score: Score;
  midi: MidiApi;
  onBeat: (beat: number | null) => void;
  onResult?: (result: Result) => void;
}

/** The choice between the two ways of practising, and the panel for the one chosen. */
export function PracticeArea({ scoreKey, score, midi, onBeat, onResult }: Props) {
  const [mode, setMode] = useState<'wait' | 'tempo'>('wait');
  return (
    <>
      <div className="tabs" role="group" aria-label="Mod de exersare">
        <button aria-pressed={mode === 'wait'} onClick={() => setMode('wait')}>
          Aștept notele (fără grabă)
        </button>
        <button aria-pressed={mode === 'tempo'} onClick={() => setMode('tempo')}>
          Cu tempo și ritm
        </button>
      </div>
      {mode === 'wait' ? (
        <PracticePanel key={`wait-${scoreKey}`} score={score} midi={midi} onBeat={onBeat} onResult={onResult} />
      ) : (
        <RhythmPanel key={`tempo-${scoreKey}`} score={score} midi={midi} onBeat={onBeat} onResult={onResult} />
      )}
    </>
  );
}
