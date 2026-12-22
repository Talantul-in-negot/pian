/**
 * Tempo mode: how close each played note is to where the score wants it.
 * Times are in milliseconds on the performance.now() clock. Beat 0 of the score is at `t0`.
 * Each note played is credited to the nearest step (in time) that still needs that pitch and
 * lies within half a beat; anything else counts as an extra note. A run is mutated in place:
 * MIDI notes arrive in bursts and each must see the previous one.
 */
import type { Step } from './practice';

export interface TimingConfig {
  beatMs: number;
  t0: number;
}

export interface RhythmRun {
  /** Per step: pitch to deviation in ms (played minus expected; positive = late). */
  got: Map<number, number>[];
  /** Notes that matched nothing: wrong pitch, or too far from where it was due. */
  extra: { midi: number; time: number }[];
}

export type Verdict = 'ontime' | 'early' | 'late';

export const newRhythmRun = (steps: Step[]): RhythmRun => ({ got: steps.map(() => new Map()), extra: [] });

export const expectedTime = (step: Step, cfg: TimingConfig) => cfg.t0 + step.start * cfg.beatMs;

/** How far from its due time a note may be and still count as that note. */
export const windowMs = (beatMs: number) => Math.max(180, beatMs * 0.5);

/** Within this many ms counts as "on time". */
export const onTimeLimitMs = (beatMs: number) => Math.max(60, beatMs * 0.15);

export function verdictOf(deviationMs: number, beatMs: number): Verdict {
  if (Math.abs(deviationMs) <= onTimeLimitMs(beatMs)) return 'ontime';
  return deviationMs < 0 ? 'early' : 'late';
}

export type NoteResult = { kind: 'matched'; step: number; deviation: number } | { kind: 'extra' };

export function registerNote(
  run: RhythmRun,
  steps: Step[],
  cfg: TimingConfig,
  midi: number,
  time: number,
): NoteResult {
  const limit = windowMs(cfg.beatMs);
  let best = -1;
  let bestDistance = Infinity;
  steps.forEach((step, i) => {
    if (!step.notes.includes(midi) || run.got[i].has(midi)) return;
    const distance = Math.abs(time - expectedTime(step, cfg));
    if (distance <= limit && distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  if (best < 0) {
    run.extra.push({ midi, time });
    return { kind: 'extra' };
  }
  const deviation = time - expectedTime(steps[best], cfg);
  run.got[best].set(midi, deviation);
  return { kind: 'matched', step: best, deviation };
}

export interface RhythmSummary {
  totalNotes: number;
  /** Notes played at the right pitch, near enough to their due time. */
  hitNotes: number;
  /** Of those, the ones within the on-time limit. */
  onTimeNotes: number;
  missedNotes: number;
  extraNotes: number;
  /** Average signed deviation of the hit notes in ms (positive = late), or null when none. */
  meanDeviationMs: number | null;
  /** Share of all notes that were hit on time, less the keys struck for nothing, 0-100. */
  percent: number;
  /** Printed measure numbers where a note was missed, off time or extra, ascending. */
  problemMeasures: number[];
}

export function summarizeRhythm(run: RhythmRun, steps: Step[], cfg: TimingConfig): RhythmSummary {
  let total = 0;
  let hit = 0;
  let onTime = 0;
  let deviationSum = 0;
  const problems = new Set<number>();

  steps.forEach((step, i) => {
    for (const midi of step.notes) {
      total++;
      const dev = run.got[i].get(midi);
      if (dev === undefined) {
        problems.add(step.measure);
        continue;
      }
      hit++;
      deviationSum += dev;
      if (verdictOf(dev, cfg.beatMs) === 'ontime') onTime++;
      else problems.add(step.measure);
    }
  });

  for (const e of run.extra) {
    // blame the measure of the step due closest to the stray note
    let nearest = steps[0];
    for (const s of steps) {
      if (Math.abs(e.time - expectedTime(s, cfg)) < Math.abs(e.time - expectedTime(nearest, cfg))) nearest = s;
    }
    if (nearest) problems.add(nearest.measure);
  }

  // a wrong key in place of the right one is already counted as a missed note; only the keys beyond that cost more,
  // otherwise striking every key would still score
  const surplus = Math.max(0, run.extra.length - (total - hit));

  return {
    totalNotes: total,
    hitNotes: hit,
    onTimeNotes: onTime,
    missedNotes: total - hit,
    extraNotes: run.extra.length,
    meanDeviationMs: hit ? deviationSum / hit : null,
    percent: total ? Math.round((Math.max(0, onTime - surplus) / total) * 100) : 0,
    problemMeasures: [...problems].sort((a, b) => a - b),
  };
}
