/**
 * "Wait mode": the score does not move on until the notes of the current step are played.
 * A step is everything that starts at the same moment (both hands together). A note
 * that is not part of the current step is a mistake and does not advance anything.
 * Pure functions over plain data, so the whole thing is easy to test.
 */
import type { ScoreNote } from './score';

export interface Step {
  /** Start in quarter-note beats; matches the score notes. */
  start: number;
  measure: number;
  /** The distinct pitches to play at this moment, ascending. */
  notes: number[];
}

export type Hand = 'both' | 'right' | 'left';

const SAME_MOMENT = 1e-3; // beats

/** Group notes that start together. `hand` keeps only staff 1 (right) or staff 2 (left). */
export function buildSteps(notes: ScoreNote[], hand: Hand = 'both'): Step[] {
  const wanted = notes.filter((n) => hand === 'both' || (hand === 'right' ? n.staff === 1 : n.staff === 2));
  const sorted = [...wanted].sort((a, b) => a.start - b.start);
  const steps: Step[] = [];
  for (const n of sorted) {
    const last = steps[steps.length - 1];
    if (last && Math.abs(n.start - last.start) < SAME_MOMENT) {
      if (!last.notes.includes(n.midi)) last.notes.push(n.midi);
      last.measure = Math.min(last.measure, n.measure);
    } else {
      steps.push({ start: n.start, measure: n.measure, notes: [n.midi] });
    }
  }
  for (const s of steps) s.notes.sort((a, b) => a - b);
  return steps;
}

export interface Run {
  /** Index of the step being played; equals the step count when finished. */
  index: number;
  /** Notes of the current step already played. */
  pressed: number[];
  /** Wrong notes played at each step. */
  wrong: number[][];
  /** The piece moved on after a wrong note and nothing right has been played since: a late fix of the step before is allowed. */
  movedOn?: boolean;
}

export type Outcome = 'partial' | 'advanced' | 'wrong' | 'ignored' | 'finished' | 'corrected';

export const newRun = (steps: Step[]): Run => ({ index: 0, pressed: [], wrong: steps.map(() => []) });

/**
 * A note struck at the current step. A wrong note is written down as a mistake; with `moveOn` the piece then goes on to
 * the next step (the learner keeps playing and only the mistakes are counted), otherwise it waits for the right note.
 */
export function pressNote(run: Run, steps: Step[], midi: number, moveOn = false): { run: Run; outcome: Outcome } {
  if (run.index >= steps.length) return { run, outcome: 'finished' };
  const step = steps[run.index];

  if (!step.notes.includes(midi)) {
    const wrong = run.wrong.map((w, i) => (i === run.index ? [...w, midi] : w));
    if (!moveOn) return { run: { ...run, wrong }, outcome: 'wrong' };
    // a note of the step just left, played right after the mistake, is the learner fixing it: the mistake stays written
    // down once, and the fix is neither a second mistake nor a move
    if (run.movedOn && run.index > 0 && steps[run.index - 1].notes.includes(midi)) return { run, outcome: 'corrected' };
    return { run: { ...run, wrong, index: run.index + 1, pressed: [], movedOn: true }, outcome: 'wrong' };
  }
  if (run.pressed.includes(midi)) return { run, outcome: 'ignored' }; // key bounced or struck twice

  const pressed = [...run.pressed, midi];
  if (pressed.length < step.notes.length) return { run: { ...run, pressed, movedOn: false }, outcome: 'partial' };
  const index = run.index + 1;
  return { run: { ...run, index, pressed: [], movedOn: false }, outcome: index >= steps.length ? 'finished' : 'advanced' };
}

export interface Summary {
  totalSteps: number;
  completedSteps: number;
  /** Completed steps played without any wrong note. */
  cleanSteps: number;
  wrongNotes: number;
  /** Printed measure numbers where something went wrong, ascending. */
  problemMeasures: number[];
  finished: boolean;
  /** 0-100, of the steps completed so far. */
  percent: number;
}

export function summarize(run: Run, steps: Step[]): Summary {
  let clean = 0;
  const problems = new Set<number>();
  let wrongNotes = 0;
  run.wrong.forEach((w, i) => {
    wrongNotes += w.length;
    if (w.length > 0) problems.add(steps[i].measure);
    if (i < run.index && w.length === 0) clean++;
  });
  return {
    totalSteps: steps.length,
    completedSteps: run.index,
    cleanSteps: clean,
    wrongNotes,
    problemMeasures: [...problems].sort((a, b) => a - b),
    finished: run.index >= steps.length,
    percent: run.index === 0 ? 0 : Math.round((clean / run.index) * 100),
  };
}
