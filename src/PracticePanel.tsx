import { useEffect, useMemo, useRef, useState } from 'react';
import { noteName } from './midi';
import { isConnected, PracticeNotices } from './PracticeNotices';
import { buildSteps, newRun, pressNote, settle, STRIKE_MS, summarize, type Hand, type Outcome, type Run, type Step } from './practice';
import type { Result } from './progress';
import type { Score } from './score';
import type { MidiApi } from './useMidi';

interface Feedback {
  kind: 'ok' | 'wrong' | 'partial';
  text: string;
}

const names = (notes: number[]) => notes.map(noteName).join(' + ');

/** `pressed` are the keys already right at the step the note was judged at. */
function describe(outcome: Outcome, played: number, pressed: number[], step: Step | undefined, moveOn: boolean): Feedback | null {
  const left = step?.notes.filter((n) => !pressed.includes(n) && n !== played) ?? [];
  switch (outcome) {
    case 'extra':
      return { kind: 'wrong', text: `${noteName(played)} e în plus. Am notat greșeala; mergi mai departe.` };
    case 'wrong': {
      const need = step?.notes.filter((n) => !pressed.includes(n)) ?? [];
      return {
        kind: 'wrong',
        text: moveOn
          ? `Ai cântat ${noteName(played)}, trebuia ${names(need)}. Am notat greșeala; mergi mai departe.`
          : `Ai cântat ${noteName(played)}. Trebuie: ${names(need)}`,
      };
    }
    case 'partial':
      return { kind: 'partial', text: `Bine! Mai lipsește: ${names(left)}` };
    case 'corrected':
      return { kind: 'partial', text: `${noteName(played)}: bine, dar greșeala de adineauri rămâne notată. Continuă.` };
    case 'advanced':
      return { kind: 'ok', text: 'Corect!' };
    case 'finished':
      return { kind: 'ok', text: 'Gata!' };
    default:
      return null; // a key struck twice: keep what is shown
  }
}

interface Props {
  score: Score;
  midi: MidiApi;
  /** Tells the score where to put the cursor (quarter-note beat), or null to hide it. */
  onBeat: (beat: number | null) => void;
  /** Called once when the piece is played to the end. */
  onResult?: (result: Result) => void;
}

export function PracticePanel({ score, midi, onBeat, onResult }: Props) {
  const [hand, setHand] = useState<Hand>('both');
  const steps = useMemo(() => buildSteps(score.notes, hand), [score, hand]);
  const [run, setRun] = useState<Run>(() => newRun(steps));
  const [active, setActive] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  // a wrong note is only written down and the piece goes on (the default); switch off to wait for the right note
  const [moveOn, setMoveOn] = useState(true);

  // The MIDI handler reads this, not React state: two notes of a chord can arrive before React re-renders.
  const latest = useRef({ run, active, steps, moveOn });
  latest.current = { run, active, steps, moveOn };
  // after a mistake the piece goes on once the strike is over, even if no other key follows
  const closing = useRef<number>();
  const cancelClosing = () => window.clearTimeout(closing.current);
  useEffect(() => cancelClosing, []);

  useEffect(() => {
    cancelClosing();
    const fresh = newRun(steps);
    latest.current = { ...latest.current, run: fresh, active: false, steps };
    setRun(fresh);
    setActive(false);
    setFeedback(null);
  }, [steps]);

  useEffect(
    () =>
      midi.subscribe((ev, time) => {
        const cur = latest.current;
        if (!cur.active || ev.type !== 'noteOn') return;
        const { run: next, outcome, step } = pressNote(cur.run, cur.steps, ev.note, cur.moveOn, time);
        latest.current = { ...cur, run: next };
        setRun(next);
        const fb = describe(outcome, ev.note, step === cur.run.index ? cur.run.pressed : [], cur.steps[step], cur.moveOn);
        if (fb) setFeedback(fb);
        cancelClosing();
        if (!next.slipped) return;
        closing.current = window.setTimeout(() => {
          const done = settle(latest.current.run);
          latest.current = { ...latest.current, run: done };
          setRun(done);
          setFeedback({ kind: 'wrong', text: 'Am notat greșeala; mergi mai departe.' });
        }, STRIKE_MS);
      }),
    [midi.subscribe], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    onBeat(active && run.index < steps.length ? steps[run.index].start : null);
  }, [active, run.index, steps, onBeat]);
  useEffect(() => () => onBeat(null), [onBeat]);

  function start() {
    cancelClosing();
    const fresh = newRun(steps);
    latest.current = { ...latest.current, run: fresh, active: true, steps };
    setRun(fresh);
    setActive(true);
    setFeedback(null);
  }
  function stop() {
    cancelClosing();
    latest.current = { ...latest.current, active: false };
    setActive(false);
  }

  const summary = summarize(run, steps);

  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const reported = useRef(false);
  useEffect(() => {
    if (!summary.finished) {
      reported.current = false;
    } else if (active && !reported.current) {
      reported.current = true;
      onResultRef.current?.({ mode: 'wait', percent: summary.percent, speed: 1, hand });
    }
  }, [summary.finished, summary.percent, active, hand]);
  const current = active && !summary.finished ? steps[run.index] : null;
  const connected = isConnected(midi);

  return (
    <section className="practice" aria-label="Exersare">
      <div className="practice-row">
        <label>
          Mâinile{' '}
          <select value={hand} onChange={(e) => setHand(e.target.value as Hand)}>
            <option value="both">ambele</option>
            <option value="right">doar dreapta</option>
            <option value="left">doar stânga</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={moveOn} onChange={(e) => setMoveOn(e.target.checked)} /> la o greșeală merg mai departe
          (doar o notez)
        </label>
      </div>

      <PracticeNotices midi={midi} steps={steps} />

      <div className="practice-row">
        {!active && !summary.finished && (
          <button className="primary" onClick={start} disabled={!connected || steps.length === 0}>
            Începe
          </button>
        )}
        {(active || summary.finished) && (
          <>
            <button className="secondary" onClick={start}>
              De la capăt
            </button>
            {active && !summary.finished && (
              <button className="secondary" onClick={stop}>
                Oprește
              </button>
            )}
          </>
        )}
      </div>

      {active && (
        <div className="practice-status" aria-live="polite">
          <p className="practice-step">
            Pasul {Math.min(run.index + 1, steps.length)} din {steps.length}
          </p>
          {feedback && <p className={`feedback ${feedback.kind}`}>{feedback.text}</p>}
        </div>
      )}

      {summary.finished && (
        <div className="result" role="status">
          <h2>Rezultat: {summary.percent}%</h2>
          <p>
            {summary.cleanSteps} din {summary.totalSteps} pași fără nicio greșeală · {summary.wrongNotes}{' '}
            {summary.wrongNotes === 1 ? 'notă greșită' : 'note greșite'}
          </p>
          {summary.problemMeasures.length > 0 ? (
            <p>
              Mai exersează {summary.problemMeasures.length === 1 ? 'măsura' : 'măsurile'}:{' '}
              <b>{summary.problemMeasures.join(', ')}</b>
            </p>
          ) : (
            <p>Nicio greșeală. Foarte bine!</p>
          )}
        </div>
      )}
    </section>
  );
}
