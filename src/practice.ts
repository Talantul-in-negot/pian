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
  /** A wrong key was struck at this step while moving on: it closes once the strike is over (see `settle`). */
  slipped?: boolean;
  /** The piece moved on after a wrong note and nothing right has been played since: a late fix of the step before is allowed. */
  movedOn?: boolean;
  /** When the last key was struck, in ms. */
  at?: number;
}

/** Keys struck this close together are one strike of the hands: a chord is never perfectly simultaneous. */
export const STRIKE_MS = 150;

export type Outcome = 'partial' | 'advanced' | 'wrong' | 'extra' | 'ignored' | 'finished' | 'corrected';

export const newRun = (steps: Step[]): Run => ({ index: 0, pressed: [], wrong: steps.map(() => []) });

/** The strike that held a wrong key is over: go on to the next step. Does nothing when there was none. */
export function settle(run: Run): Run {
  return run.slipped ? { ...run, index: run.index + 1, pressed: [], slipped: false, movedOn: true } : run;
}

const noted = (run: Run, step: number, midi: number) => run.wrong.map((w, i) => (i === step ? [...w, midi] : w));

/**
 * A note struck at the current step, at `time` ms. A wrong note is written down as a mistake. Without `moveOn` the piece
 * waits for the right note. With it the learner keeps playing: the step stays open for the rest of that strike (the
 * other keys of a chord belong to it, not to the next step) and then closes. `step` is the one the key was judged at.
 */
export function pressNote(
  before: Run,
  steps: Step[],
  midi: number,
  moveOn = false,
  time = performance.now(),
): { run: Run; outcome: Outcome; step: number } {
  let run = before;
  const sameStrike = run.at !== undefined && time - run.at <= STRIKE_MS;
  // a later key, or one that only the next step asks for, ends a strike that had a mistake in it
  if (run.slipped && (!sameStrike || (!steps[run.index].notes.includes(midi) && steps[run.index + 1]?.notes.includes(midi)))) {
    run = settle(run);
  }
  const index = run.index;
  if (index >= steps.length) return { run, outcome: 'finished', step: index };
  const step = steps[index];
  const last = steps[index - 1];

  if (!step.notes.includes(midi)) {
    if (!moveOn) return { run: { ...run, wrong: noted(run, index, midi), at: time }, outcome: 'wrong', step: index };
    // a key too many in the strike that has just completed the step before belongs to that step
    if (last && sameStrike && !run.slipped && run.pressed.length === 0) {
      if (last.notes.includes(midi)) return { run, outcome: 'ignored', step: index - 1 }; // the key sent twice
      return { run: { ...run, wrong: noted(run, index - 1, midi), at: time }, outcome: 'extra', step: index - 1 };
    }
    // a note of the step just left, played right after the mistake, is the learner fixing it: the mistake stays written
    // down once, and the fix is neither a second mistake nor a move
    if (run.movedOn && last?.notes.includes(midi)) return { run, outcome: 'corrected', step: index };
    return { run: { ...run, wrong: noted(run, index, midi), slipped: true, at: time }, outcome: 'wrong', step: index };
  }
  if (run.pressed.includes(midi)) return { run, outcome: 'ignored', step: index }; // key bounced or struck twice

  const pressed = [...run.pressed, midi];
  if (pressed.length < step.notes.length) {
    return { run: { ...run, pressed, movedOn: false, at: time }, outcome: 'partial', step: index };
  }
  return {
    run: { ...run, index: index + 1, pressed: [], slipped: false, movedOn: false, at: time },
    outcome: index + 1 >= steps.length ? 'finished' : 'advanced',
    step: index,
  };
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
