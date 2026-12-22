import { describe, expect, it } from 'vitest';
import { buildSteps } from './practice';
import type { ScoreNote } from './score';
import { newRhythmRun, onTimeLimitMs, registerNote, summarizeRhythm, verdictOf, windowMs } from './timing';

const n = (midi: number, start: number, staff = 1, measure = 1): ScoreNote => ({
  midi, start, duration: 1, part: 0, staff, measure,
});

// 120 bpm: a beat is 500 ms; beat 0 is at 1000 ms
const cfg = { beatMs: 500, t0: 1000 };
const at = (beat: number, offsetMs = 0) => cfg.t0 + beat * cfg.beatMs + offsetMs;

// C4 on beat 0, D4 on 1, E4 on 2, then G4 with C3 together on 3 (measure 2)
const steps = buildSteps([n(60, 0), n(62, 1), n(64, 2), n(67, 3, 1, 2), n(48, 3, 2, 2)]);

describe('thresholds', () => {
  it('scale with the tempo but keep a floor', () => {
    expect(onTimeLimitMs(500)).toBe(75);
    expect(onTimeLimitMs(200)).toBe(60);
    expect(windowMs(500)).toBe(250);
    expect(windowMs(200)).toBe(180);
  });

  it('calls a note early, on time or late', () => {
    expect(verdictOf(-30, 500)).toBe('ontime');
    expect(verdictOf(75, 500)).toBe('ontime');
    expect(verdictOf(-120, 500)).toBe('early');
    expect(verdictOf(120, 500)).toBe('late');
  });
});

describe('registerNote', () => {
  it('matches a note to its step and reports the deviation', () => {
    const run = newRhythmRun(steps);
    expect(registerNote(run, steps, cfg, 60, at(0, 20))).toEqual({ kind: 'matched', step: 0, deviation: 20 });
    expect(registerNote(run, steps, cfg, 62, at(1, -90))).toEqual({ kind: 'matched', step: 1, deviation: -90 });
  });

  it('treats a wrong pitch as an extra note', () => {
    const run = newRhythmRun(steps);
    expect(registerNote(run, steps, cfg, 61, at(0)).kind).toBe('extra');
    expect(run.extra).toEqual([{ midi: 61, time: at(0) }]);
  });

  it('treats a note too far from its due time as extra, and does not steal the next step', () => {
    const run = newRhythmRun(steps);
    expect(registerNote(run, steps, cfg, 60, at(0, 400)).kind).toBe('extra'); // 400 ms > 250 ms window
    expect(run.got[0].size).toBe(0);
  });

  it('credits a repeated note to the nearest step, not the first', () => {
    const rep = buildSteps([n(60, 0), n(60, 1)]);
    const run = newRhythmRun(rep);
    // 400 ms late for step 0 is out of reach, but only 100 ms early for step 1
    expect(registerNote(run, rep, cfg, 60, at(0, 400))).toEqual({ kind: 'matched', step: 1, deviation: -100 });
  });

  it('does not count the same note twice for one step', () => {
    const run = newRhythmRun(steps);
    registerNote(run, steps, cfg, 60, at(0));
    expect(registerNote(run, steps, cfg, 60, at(0, 30)).kind).toBe('extra');
  });

  it('matches each note of a chord separately', () => {
    const run = newRhythmRun(steps);
    expect(registerNote(run, steps, cfg, 67, at(3, 10))).toMatchObject({ step: 3, deviation: 10 });
    expect(registerNote(run, steps, cfg, 48, at(3, 60))).toMatchObject({ step: 3, deviation: 60 });
  });
});

describe('summarizeRhythm', () => {
  it('scores a perfect run 100% with no tendency', () => {
    const run = newRhythmRun(steps);
    registerNote(run, steps, cfg, 60, at(0));
    registerNote(run, steps, cfg, 62, at(1));
    registerNote(run, steps, cfg, 64, at(2));
    registerNote(run, steps, cfg, 67, at(3));
    registerNote(run, steps, cfg, 48, at(3));
    expect(summarizeRhythm(run, steps, cfg)).toMatchObject({
      totalNotes: 5, hitNotes: 5, onTimeNotes: 5, missedNotes: 0, extraNotes: 0,
      meanDeviationMs: 0, percent: 100, problemMeasures: [],
    });
  });

  it('counts late, missed and extra notes, and names the measures', () => {
    const run = newRhythmRun(steps);
    registerNote(run, steps, cfg, 60, at(0, 10)); // on time
    registerNote(run, steps, cfg, 62, at(1, 150)); // late, measure 1
    // 64 never played: missed, measure 1
    registerNote(run, steps, cfg, 67, at(3, -10)); // on time, but 48 is missing (measure 2)
    registerNote(run, steps, cfg, 70, at(3, 20)); // wrong pitch near beat 3: measure 2
    const s = summarizeRhythm(run, steps, cfg);
    expect(s).toMatchObject({ totalNotes: 5, hitNotes: 3, onTimeNotes: 2, missedNotes: 2, extraNotes: 1, percent: 40 });
    expect(s.problemMeasures).toEqual([1, 2]);
    expect(s.meanDeviationMs).toBeCloseTo((10 + 150 - 10) / 3);
  });

  it('has no tendency when nothing was hit', () => {
    const s = summarizeRhythm(newRhythmRun(steps), steps, cfg);
    expect(s).toMatchObject({ hitNotes: 0, percent: 0, meanDeviationMs: null });
  });
});

describe('keys struck for nothing', () => {
  const steps = [0, 1, 2, 3].map((start) => ({ start, measure: 1, notes: [60] }));
  const cfg = { beatMs: 500, t0: 0 };

  it('cost a note each, so striking everything scores nothing', () => {
    const run = newRhythmRun(steps);
    steps.forEach((s) => [60, 61, 62, 63, 64].forEach((n) => registerNote(run, steps, cfg, n, s.start * 500)));
    expect(summarizeRhythm(run, steps, cfg)).toMatchObject({ onTimeNotes: 4, extraNotes: 16, percent: 0 });
  });

  it('do not cost twice when they replace the right note', () => {
    const run = newRhythmRun(steps);
    steps.forEach((s, i) => registerNote(run, steps, cfg, i === 1 ? 61 : 60, s.start * 500));
    expect(summarizeRhythm(run, steps, cfg)).toMatchObject({ missedNotes: 1, extraNotes: 1, percent: 75 });
  });
});
