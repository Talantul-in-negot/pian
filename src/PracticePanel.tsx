import { useEffect, useMemo, useRef, useState } from 'react';
import { KEY_RANGE, noteName } from './midi';
import { buildSteps, newRun, pressNote, summarize, type Hand, type Outcome, type Run, type Step } from './practice';
import type { Score } from './score';
import type { MidiApi } from './useMidi';

interface Feedback {
  kind: 'ok' | 'wrong' | 'partial';
  text: string;
}

const names = (notes: number[]) => notes.map(noteName).join(' + ');

function describe(outcome: Outcome, played: number, before: Run, steps: Step[]): Feedback | null {
  const left = steps[before.index]?.notes.filter((n) => !before.pressed.includes(n) && n !== played) ?? [];
  switch (outcome) {
    case 'wrong': {
      const need = steps[before.index].notes.filter((n) => !before.pressed.includes(n));
      return { kind: 'wrong', text: `Ai cântat ${noteName(played)}. Trebuie: ${names(need)}` };
    }
    case 'partial':
      return { kind: 'partial', text: `Bine! Mai lipsește: ${names(left)}` };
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
}

export function PracticePanel({ score, midi, onBeat }: Props) {
  const [hand, setHand] = useState<Hand>('both');
  const steps = useMemo(() => buildSteps(score.notes, hand), [score, hand]);
  const [run, setRun] = useState<Run>(() => newRun(steps));
  const [active, setActive] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [showNames, setShowNames] = useState(false);

  // The MIDI handler reads this, not React state: two notes of a chord can arrive before React re-renders.
  const latest = useRef({ run, active, steps });
  latest.current = { run, active, steps };

  useEffect(() => {
    const fresh = newRun(steps);
    latest.current = { run: fresh, active: false, steps };
    setRun(fresh);
    setActive(false);
    setFeedback(null);
  }, [steps]);

  useEffect(
    () =>
      midi.subscribe((ev) => {
        const cur = latest.current;
        if (!cur.active || ev.type !== 'noteOn') return;
        const { run: next, outcome } = pressNote(cur.run, cur.steps, ev.note);
        latest.current = { ...cur, run: next };
        setRun(next);
        const fb = describe(outcome, ev.note, cur.run, cur.steps);
        if (fb) setFeedback(fb);
      }),
    [midi.subscribe], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    onBeat(active && run.index < steps.length ? steps[run.index].start : null);
  }, [active, run.index, steps, onBeat]);
  useEffect(() => () => onBeat(null), [onBeat]);

  function start() {
    const fresh = newRun(steps);
    latest.current = { run: fresh, active: true, steps };
    setRun(fresh);
    setActive(true);
    setFeedback(null);
  }
  function stop() {
    latest.current = { ...latest.current, active: false };
    setActive(false);
  }

  const summary = summarize(run, steps);
  const outOfRange = steps.filter((s) => s.notes.some((n) => n < KEY_RANGE.low || n > KEY_RANGE.high)).length;
  const current = active && !summary.finished ? steps[run.index] : null;
  const connected = midi.status === 'ready' && midi.inputs.length > 0;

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
          <input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.target.checked)} /> arată numele notelor
        </label>
      </div>

      {!connected && (
        <p className={`msg ${midi.status === 'ready' ? 'warn' : ''}`}>
          {midi.status === 'unsupported' && 'Browserul acesta nu poate citi MIDI. Folosește Chrome sau Edge.'}
          {midi.status === 'denied' && 'Accesul la MIDI a fost refuzat. Permite-l din lacătul de lângă adresă.'}
          {midi.status === 'ready' && 'Orga nu este găsită. Verifică cablul și că e pornită.'}
          {(midi.status === 'idle' || midi.status === 'requesting') && 'Ca să exersezi, conectează mai întâi orga. '}
          {(midi.status === 'idle' || midi.status === 'denied') && (
            <button className="secondary" onClick={midi.connect}>
              Conectează orga
            </button>
          )}
        </p>
      )}
      {outOfRange > 0 && (
        <p className="msg warn">
          {outOfRange} pași au note în afara clapelor orgii (E1–G7), deci nu pot fi cântate pe ea.
        </p>
      )}
      {steps.length === 0 && <p className="msg warn">Nu există note pentru mâna aleasă.</p>}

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
            {current && showNames && <> · Cântă: <b>{names(current.notes.filter((n) => !run.pressed.includes(n)))}</b></>}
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
