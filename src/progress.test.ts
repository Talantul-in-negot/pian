import { describe, expect, it } from 'vitest';
import type { Level, Piece } from './curriculum';
import {
  applyResult, isUnlocked, levelStatus, loadProgress, nextPiece, saveProgress, starsFor, type Progress, type Result,
} from './progress';

const piece = (id: string, level: number): Piece => ({ id, title: id, level, tempo: 80, xml: '', spec: { id, title: id, tempo: 80, rh: '' } });
// level 1: a, b   level 2: c, d
const path = [piece('a', 1), piece('b', 1), piece('c', 2), piece('d', 2)];
const levels: Level[] = [
  { id: 1, title: 'L1', goal: '', pieces: path.slice(0, 2) },
  { id: 2, title: 'L2', goal: '', pieces: path.slice(2) },
];

const wait = (percent: number, hand: Result['hand'] = 'both'): Result => ({ mode: 'wait', percent, speed: 1, hand });
const tempo = (percent: number, speed = 0.75, hand: Result['hand'] = 'both'): Result => ({ mode: 'tempo', percent, speed, hand });

describe('starsFor', () => {
  it('gives wait mode 1 star from 40% clean steps and 2 from 85%; finishing alone gives none', () => {
    expect(starsFor(wait(0))).toBe(0);
    expect(starsFor(wait(39))).toBe(0);
    expect(starsFor(wait(40))).toBe(1);
    expect(starsFor(wait(84))).toBe(1);
    expect(starsFor(wait(85))).toBe(2);
    expect(starsFor(wait(100))).toBe(2);
  });

  it('gives tempo mode 1, 2 or 3 stars by rhythm, and the third needs 75% speed or more', () => {
    expect(starsFor(tempo(39))).toBe(0);
    expect(starsFor(tempo(40))).toBe(1);
    expect(starsFor(tempo(60))).toBe(2);
    expect(starsFor(tempo(90, 0.75))).toBe(3);
    expect(starsFor(tempo(90, 1))).toBe(3);
    expect(starsFor(tempo(90, 0.5))).toBe(2); // slow: still very good, but not the top
  });

  it('counts only runs with both hands', () => {
    expect(starsFor(wait(100, 'right'))).toBe(0);
    expect(starsFor(tempo(100, 1, 'left'))).toBe(0);
  });
});

describe('unlocking', () => {
  it('opens every piece of the path from the start, and nothing else', () => {
    expect(isUnlocked({}, path, 'a')).toBe(true);
    expect(isUnlocked({}, path, 'b')).toBe(true);
    expect(isUnlocked({}, path, 'c')).toBe(true);
    expect(isUnlocked({}, path, 'nope')).toBe(false);
  });
});

describe('applyResult', () => {
  it('records stars, bests and plays without touching the input', () => {
    const start: Progress = {};
    const r = applyResult(start, path, 'a', wait(70));
    expect(start).toEqual({});
    expect(r).toMatchObject({ gained: 1, stars: 1, unlocked: null, newLevel: false, levelComplete: false });
    expect(r.progress.a).toMatchObject({ stars: 1, bestWait: 70, bestTempo: 0, plays: 1 });
  });

  it('never lowers stars or bests when a later run is worse', () => {
    const good = applyResult({}, path, 'a', tempo(95)).progress;
    const worse = applyResult(good, path, 'a', wait(10));
    expect(worse.stars).toBe(3);
    expect(worse.gained).toBe(0);
    expect(worse.progress.a).toMatchObject({ stars: 3, bestTempo: 95, bestWait: 10, plays: 2 });
  });

  it('opens nothing new, since every piece is open already', () => {
    const r = applyResult({}, path, 'a', wait(90));
    expect(r.unlocked).toBeNull();
    expect(r.newLevel).toBe(false);
  });

  it('flags a completed level, once', () => {
    const afterA = applyResult({}, path, 'a', wait(90)).progress;
    const r = applyResult(afterA, path, 'b', wait(90)); // b is the last piece of level 1
    expect(r.levelComplete).toBe(true);
    expect(applyResult(r.progress, path, 'b', wait(95)).levelComplete).toBe(false); // only once
  });

  it('gives nothing for one hand only, but still counts the play', () => {
    const r = applyResult({}, path, 'a', wait(100, 'right'));
    expect(r).toMatchObject({ gained: 0, stars: 0, unlocked: null });
    expect(r.progress.a).toMatchObject({ stars: 0, bestWait: 0, bestTempo: 0, plays: 1 });
  });
});

describe('level status and where to continue', () => {
  it('summarises a level', () => {
    const p: Progress = { a: { stars: 3, bestWait: 0, bestTempo: 90, plays: 1, history: [] }, b: { stars: 2, bestWait: 90, bestTempo: 0, plays: 1, history: [] } };
    expect(levelStatus(p, path, levels[0])).toEqual({ unlocked: true, stars: 5, maxStars: 6, complete: true });
    expect(levelStatus(p, path, levels[1])).toEqual({ unlocked: true, stars: 0, maxStars: 6, complete: false });
    expect(levelStatus({}, path, levels[1]).unlocked).toBe(true);
  });

  it('continues at the first open piece without enough stars', () => {
    expect(nextPiece({}, path).id).toBe('a');
    const p = applyResult({}, path, 'a', wait(90)).progress;
    expect(nextPiece(p, path).id).toBe('b');
    const done = ['a', 'b', 'c', 'd'].reduce((acc, id) => applyResult(acc, path, id, wait(90)).progress, {} as Progress);
    expect(nextPiece(done, path).id).toBe('d'); // finished everything: stay on the last
  });
});

describe('saving', () => {
  const memory = (): Storage => {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) } as Storage;
  };

  it('round-trips', () => {
    const s = memory();
    const p = applyResult({}, path, 'a', tempo(90)).progress;
    expect(saveProgress(p, s)).toBe(true);
    expect(loadProgress(s)).toEqual(p);
  });

  it('ignores damaged or nonsensical saved data', () => {
    const s = memory();
    s.setItem('pian.progress.v1', 'not json');
    expect(loadProgress(s)).toEqual({});
    s.setItem('pian.progress.v1', JSON.stringify({ a: { stars: 9 }, b: 'x', c: { stars: 2 } }));
    expect(loadProgress(s)).toEqual({ c: { stars: 2, bestWait: 0, bestTempo: 0, plays: 0, history: [] } });
  });

  it('reports a full storage', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } } as unknown as Storage;
    expect(saveProgress({}, full)).toBe(false);
  });
});

describe('history of a piece', () => {
  it('keeps the latest runs and reports best, average and trend', async () => {
    const { applyResult: apply, historyStats: stats, MAX_HISTORY } = await import('./progress');
    let p = {};
    const percents = [40, 50, 60, 70, 80, 85, 90, 95, 90, 95];
    percents.forEach((percent, i) => {
      p = apply(p, [], 'x', { mode: 'wait', percent, speed: 1, hand: 'both' }, 1000 + i).progress;
    });
    const s = stats((p as Record<string, import('./progress').PieceProgress>).x)!;
    expect(s).toMatchObject({ runs: 10, best: 95, recentAverage: 91, earlierAverage: 60 });
    for (let i = 0; i < 30; i++) p = apply(p, [], 'x', { mode: 'tempo', percent: 70, speed: 1, hand: 'right' }, 2000 + i).progress;
    expect((p as Record<string, import('./progress').PieceProgress>).x.history).toHaveLength(MAX_HISTORY);
    expect(stats(undefined)).toBeNull();
  });
});
