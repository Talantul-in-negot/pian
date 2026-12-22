// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { PATH } from './curriculum';
import { buildSteps, newRun, pressNote, settle, summarize, type Run, type Step } from './practice';
import { parseMusicXml } from './score';

const BAD = 30; // a key no piece asks for

/** Play the whole piece, one strike every 500 ms, with one slip at step `at`. */
function play(steps: Step[], at: number, slip: (keys: number[]) => number[]): Run {
  let run = newRun(steps);
  steps.forEach((step, i) => {
    const keys = i === at ? slip(step.notes) : step.notes;
    keys.forEach((midi, k) => (run = pressNote(run, steps, midi, true, i * 500 + k * 10).run));
  });
  return settle(run);
}

const SLIPS: [string, (keys: number[]) => number[]][] = [
  ['the lowest key missed', (k) => [BAD, ...k.slice(1)]],
  ['the highest key missed', (k) => [...k.slice(0, -1), BAD]],
  ['a key too many, first', (k) => [BAD, ...k]],
  ['a key too many, last', (k) => [...k, BAD]],
];

describe('one slip stays one mistake', () => {
  it.each(SLIPS)('%s, at every place in every piece', (name, slip) => {
    for (const piece of PATH) {
      const steps = buildSteps(parseMusicXml(piece.xml).notes);
      // after the very last chord there is nothing left to mark
      const places = name === 'a key too many, last' ? steps.length - 1 : steps.length;
      for (let at = 0; at < places; at++) {
        const s = summarize(play(steps, at, slip), steps);
        expect([s.completedSteps, s.wrongNotes, s.cleanSteps], `${piece.id} step ${at}`).toEqual([steps.length, 1, steps.length - 1]);
      }
    }
  });
});
