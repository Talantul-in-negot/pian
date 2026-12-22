import { useEffect, useMemo, useRef, useState } from 'react';
import { startMetronome, type Metronome } from './metronome';
import { noteName } from './midi';
import { isConnected, PracticeNotices } from './PracticeNotices';
import { buildSteps, type Hand, type Step } from './practice';
import type { Result } from './progress';
import type { Score } from './score';
import {
  expectedTime,
  newRhythmRun,
  registerNote,
  summarizeRhythm,
  verdictOf,
  windowMs,
  type RhythmRun,
  type RhythmSummary,
  type TimingConfig,
} from './timing';
import type { MidiApi } from './useMidi';

interface Session {
  run: RhythmRun;
  cfg: TimingConfig;
  steps: Step[];
  metronome: Metronome | null;
  timer: number;
  /** When the first click is heard. */
  startAt: number;
}

interface Last {
  kind: 'ok' | 'early' | 'late' | 'extra';
  text: string;
}

interface Props {
  score: Score;
  midi: MidiApi;
  onBeat: (beat: number | null) => void;
  /** Called once when a run ends on its own (not when stopped). */
  onResult?: (result: Result) => void;
}

const SPEEDS = [0.5, 0.75, 1];

export function RhythmPanel({ score, midi, onBeat, onResult }: Props) {
  const [hand, setHand] = useState<Hand>('both');
  const [speed, setSpeed] = useState(0.75);
  const steps = useMemo(() => buildSteps(score.notes, hand), [score, hand]);
  const [phase, setPhase] = useState<'idle' | 'running' | 'finished'>('idle');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [summary, setSummary] = useState<RhythmSummary | null>(null);
  const session = useRef<Session | null>(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  const bpm = Math.round(score.tempo * speed);
  const connected = isConnected(midi);

  /** Stop the clock and the clicks; hands back the session so a result can still be computed. */
  function halt(): Session | null {
    const s = session.current;
    session.current = null;
    if (s) {
      window.clearInterval(s.timer);
      s.metronome?.stop();
    }
    return s;
  }

  function finish() {
    const s = halt();
    if (!s) return;
    const result = summarizeRhythm(s.run, s.steps, s.cfg);
    setSummary(result);
    setPhase('finished');
    onResultRef.current?.({ mode: 'tempo', percent: result.percent, speed, hand });
    setCountdown(null);
    onBeat(null);
  }

  function tick() {
    const s = session.current;
    if (!s) return;
    const now = performance.now();
    if (now < s.cfg.t0) {
      // count-in: the clicks before the piece starts, numbered 1, 2, 3...
      setCountdown(now < s.startAt ? null : Math.floor((now - s.startAt) / s.cfg.beatMs) + 1);
      onBeat(s.steps[0].start);
    } else {
      setCountdown(null);
      const beat = (now - s.cfg.t0) / s.cfg.beatMs;
      const next = s.steps.find((st) => st.start >= beat - 0.25); // the note being played, or the next one
      onBeat(next ? next.start : null);
    }
    const lastStep = s.steps[s.steps.length - 1];
    if (now > expectedTime(lastStep, s.cfg) + windowMs(s.cfg.beatMs) + 400) finish();
  }

  function start() {
    halt();
    const beatMs = 60000 / (score.tempo * speed);
    const countIn = Math.max(1, Math.round(score.beatsPerBar));
    const metronome = startMetronome({
      beatMs,
      beats: countIn + Math.ceil(score.totalBeats) + 1,
      beatsPerBar: score.beatsPerBar,
    });
    const startAt = metronome?.firstClickAt ?? performance.now() + 300; // no audio: still keeps time, silently
    session.current = {
      run: newRhythmRun(steps),
      cfg: { beatMs, t0: startAt + countIn * beatMs },
      steps,
      metronome,
      startAt,
      timer: window.setInterval(tick, 50),
    };
    setPhase('running');
    setSummary(null);
    setLast(null);
    setCountdown(null);
  }

  function stop() {
    halt();
    setPhase('idle');
    setCountdown(null);
    onBeat(null);
  }

  // a different hand or speed means a different exercise
  useEffect(() => {
    halt();
    setPhase('idle');
    setSummary(null);
    setLast(null);
    setCountdown(null);
    onBeat(null);
    // halt and onBeat are not dependencies on purpose: this is a reset keyed on the exercise only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, speed]);

  useEffect(
    () =>
      midi.subscribe((ev, time) => {
        const s = session.current;
        if (!s || ev.type !== 'noteOn') return;
        const r = registerNote(s.run, s.steps, s.cfg, ev.note, time);
        const name = noteName(ev.note);
        if (r.kind === 'extra') {
          setLast({ kind: 'extra', text: `${name}: nu este nota așteptată acum` });
          return;
        }
        const v = verdictOf(r.deviation, s.cfg.beatMs);
        const ms = Math.round(Math.abs(r.deviation));
        setLast(
          v === 'ontime'
            ? { kind: 'ok', text: `${name}: la timp` }
            : { kind: v, text: `${name}: prea ${v === 'early' ? 'devreme' : 'târziu'} (${ms} ms)` },
        );
      }),
    [midi.subscribe], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(
    () => () => {
      halt();
      onBeat(null);
    },
    // cleanup on unmount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <section className="practice" aria-label="Exersare cu tempo">
      <div className="practice-row">
        <label>
          Mâinile{' '}
          <select value={hand} onChange={(e) => setHand(e.target.value as Hand)} disabled={phase === 'running'}>
            <option value="both">ambele</option>
            <option value="right">doar dreapta</option>
            <option value="left">doar stânga</option>
          </select>
        </label>
        <label>
          Viteza{' '}
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} disabled={phase === 'running'}>
            {SPEEDS.map((v) => (
              <option key={v} value={v}>
                {v * 100}%
              </option>
            ))}
          </select>
        </label>
        <span className="tempo-note">tempo: {bpm} bătăi/minut</span>
      </div>

      <PracticeNotices midi={midi} steps={steps} />
      <p className="hint">Oprește acompaniamentul automat al orgii. Vei auzi un metronom din laptop, cu o numărătoare înainte.</p>

      <div className="practice-row">
        {phase !== 'running' && (
          <button className="primary" onClick={start} disabled={!connected || steps.length === 0}>
            {phase === 'finished' ? 'Încă o dată' : 'Începe'}
          </button>
        )}
        {phase === 'running' && (
          <button className="secondary" onClick={stop}>
            Oprește
          </button>
        )}
      </div>

      {phase === 'running' && (
        <div className="practice-status" aria-live="polite">
          {countdown !== null ? (
            <p className="countdown" aria-label={`Numărătoare ${countdown}`}>
              {countdown}
            </p>
          ) : (
            <p className="practice-step">Cântă după metronom</p>
          )}
          {last && <p className={`feedback ${last.kind === 'ok' ? 'ok' : last.kind === 'extra' ? 'wrong' : 'partial'}`}>{last.text}</p>}
        </div>
      )}

      {phase === 'finished' && summary && <RhythmResult summary={summary} />}
    </section>
  );
}

function RhythmResult({ summary }: { summary: RhythmSummary }) {
  const mean = summary.meanDeviationMs;
  return (
    <div className="result" role="status">
      <h2>Ritm: {summary.percent}%</h2>
      <p>
        {summary.onTimeNotes} din {summary.totalNotes} note cântate la timp · {summary.missedNotes}{' '}
        {summary.missedNotes === 1 ? 'ratată' : 'ratate'} · {summary.extraNotes} în plus sau greșite
        {summary.extraNotes > summary.missedNotes && ' · notele în plus scad scorul'}
      </p>
      {mean !== null && (
        <p>
          {Math.abs(mean) >= 40
            ? `Tinzi să cânți mai ${mean > 0 ? 'târziu' : 'devreme'}, în medie cu aproximativ ${Math.round(Math.abs(mean))} ms.`
            : 'Ai ținut bine pulsul, în medie.'}
        </p>
      )}
      {summary.problemMeasures.length > 0 ? (
        <p>
          Mai exersează {summary.problemMeasures.length === 1 ? 'măsura' : 'măsurile'}: <b>{summary.problemMeasures.join(', ')}</b>
        </p>
      ) : (
        <p>Nicio problemă. Foarte bine!</p>
      )}
    </div>
  );
}
