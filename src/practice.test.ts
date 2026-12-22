import { describe, expect, it } from 'vitest';
import { buildSteps, newRun, pressNote, summarize, type Run, type Step, settle } from './practice';
import type { ScoreNote } from './score';

const n = (midi: number, start: number, staff = 1, measure = 1): ScoreNote => ({
  midi, start, duration: 1, part: 0, staff, measure,
});

/** Feed a sequence of played notes and return the final run. */
function play(steps: Step[], midis: number[]): Run {
  let run = newRun(steps);
  for (const m of midis) run = pressNote(run, steps, m).run;
  return run;
}

describe('buildSteps', () => {
  it('groups notes that start together, both hands, ascending, without duplicates', () => {
    const steps = buildSteps([n(64, 0), n(48, 0, 2), n(60, 0), n(60, 0, 2), n(62, 1)]);
    expect(steps.map((s) => [s.start, s.notes])).toEqual([
      [0, [48, 60, 64]],
      [1, [62]],
    ]);
  });

  it('keeps only one hand when asked', () => {
    const notes = [n(60, 0), n(48, 0, 2), n(62, 1), n(50, 1, 2)];
    expect(buildSteps(notes, 'right').map((s) => s.notes)).toEqual([[60], [62]]);
    expect(buildSteps(notes, 'left').map((s) => s.notes)).toEqual([[48], [50]]);
  });

  it('does not make a step for a note held from before', () => {
    // left hand whole note at 0, right hand quarters at 0..3: four steps, the held note only in the first
    const steps = buildSteps([n(48, 0, 2), n(60, 0), n(62, 1), n(64, 2), n(65, 3)]);
    expect(steps.map((s) => s.notes)).toEqual([[48, 60], [62], [64], [65]]);
  });

  it('takes the lowest measure of a step', () => {
    expect(buildSteps([n(60, 4, 1, 2), n(48, 4, 2, 3)])[0].measure).toBe(2);
  });
});

describe('pressNote', () => {
  const steps = buildSteps([n(60, 0), n(62, 1), n(64, 2), n(48, 2, 2)]); // C, D, then E+C3 together

  it('advances on the right note', () => {
    const r = pressNote(newRun(steps), steps, 60);
    expect(r.outcome).toBe('advanced');
    expect(r.run.index).toBe(1);
  });

  it('counts a wrong note and stays on the step', () => {
    const r = pressNote(newRun(steps), steps, 61);
    expect(r.outcome).toBe('wrong');
    expect(r.run.index).toBe(0);
    expect(r.run.wrong[0]).toEqual([61]);
  });

  it('needs every note of a chord, in any order, and says "partial" meanwhile', () => {
    let run = play(steps, [60, 62]);
    let r = pressNote(run, steps, 64);
    expect(r.outcome).toBe('partial');
    expect(r.run.index).toBe(2);
    r = pressNote(r.run, steps, 48);
    expect(r.outcome).toBe('finished');
    expect(r.run.index).toBe(3);

    run = play(steps, [60, 62, 48, 64]); // other order
    expect(run.index).toBe(3);
  });

  it('ignores the same chord note struck twice', () => {
    const run = play(steps, [60, 62, 64]);
    const r = pressNote(run, steps, 64);
    expect(r.outcome).toBe('ignored');
    expect(r.run.wrong.flat()).toEqual([]);
  });

  it('needs the same note again for the next step (repeated notes)', () => {
    const rep = buildSteps([n(60, 0), n(60, 1)]);
    expect(play(rep, [60]).index).toBe(1);
    expect(play(rep, [60, 60]).index).toBe(2);
  });

  it('does nothing after the end', () => {
    const run = play(steps, [60, 62, 64, 48]);
    expect(pressNote(run, steps, 70).outcome).toBe('finished');
  });
});

describe('summarize', () => {
  const steps = buildSteps([n(60, 0, 1, 1), n(62, 1, 1, 1), n(64, 4, 1, 2), n(65, 5, 1, 3)]);

  it('reports a clean run as 100%', () => {
    expect(summarize(play(steps, [60, 62, 64, 65]), steps)).toMatchObject({
      finished: true, percent: 100, wrongNotes: 0, cleanSteps: 4, problemMeasures: [],
    });
  });

  it('counts wrong notes, problem measures and clean steps', () => {
    // wrong in measure 1 (twice on the same step) and in measure 3
    const run = play(steps, [61, 63, 60, 62, 64, 70, 65]);
    expect(summarize(run, steps)).toMatchObject({
      finished: true, completedSteps: 4, cleanSteps: 2, wrongNotes: 3, problemMeasures: [1, 3], percent: 50,
    });
  });

  it('is 0% and unfinished before any step is completed', () => {
    expect(summarize(newRun(steps), steps)).toMatchObject({ finished: false, percent: 0, completedSteps: 0 });
  });
});

describe('moving on after a mistake', () => {
  const steps = [
    { start: 0, measure: 1, notes: [60] },
    { start: 1, measure: 1, notes: [62] },
    { start: 2, measure: 2, notes: [64] },
  ];

  it('writes the mistake down and goes on to the next step', () => {
    let run = newRun(steps);
    ({ run } = pressNote(run, steps, 61, true, 0)); // wrong at step 1: moves on once the strike is over
    expect(run.wrong[0]).toEqual([61]);
    run = settle(run);
    expect(run.index).toBe(1);
    ({ run } = pressNote(run, steps, 62, true, 1000));
    const { run: end, outcome } = pressNote(run, steps, 64, true, 1005);
    expect(outcome).toBe('finished');
    const s = summarize(end, steps);
    expect(s).toMatchObject({ finished: true, cleanSteps: 2, wrongNotes: 1, problemMeasures: [1], percent: 67 });
  });

  it('still waits for the right note when asked to', () => {
    const { run, outcome } = pressNote(newRun(steps), steps, 61);
    expect(outcome).toBe('wrong');
    expect(run.index).toBe(0);
  });

  it('does not count a fix of the step just missed as a second mistake', () => {
    let run = newRun(steps);
    ({ run } = pressNote(run, steps, 61, true, 0)); // wrong at step 1, moves on to step 2
    const fix = pressNote(settle(run), steps, 60, true, 500); // the note of step 1, played late
    expect(fix.outcome).toBe('corrected');
    expect(fix.run.index).toBe(1);
    expect(fix.run.wrong.flat()).toEqual([61]);
    // after a right note at the current step, an old note is a mistake again
    ({ run } = pressNote(fix.run, steps, 62, true, 1000));
    expect(pressNote(run, steps, 60, true, 1500).outcome).toBe('wrong');
  });
});
