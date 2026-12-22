/**
 * Stars, unlocking and saving for the learning path.
 *
 * Stars, per piece, from the best result so far (only a run with both hands counts):
 *   1 star   wait mode finished with 40% or more of the steps clean, or tempo mode at 40% or more
 *   2 stars  wait mode at 85% or more, or tempo mode at 60% or more
 *   3 stars  tempo mode at 85% or more, at 75% of the written speed or faster
 * Every piece is open from the start; the stars only show how well it is played. (Locking is kept in the API so it
 * could return: isUnlocked is the one place that decides.)
 */
import type { Level, Piece } from './curriculum';
import type { Hand } from './practice';

export type Stars = 0 | 1 | 2 | 3;

export interface PieceProgress {
  stars: Stars;
  /** Best result in each mode, 0-100 (only runs with both hands). */
  bestWait: number;
  bestTempo: number;
  plays: number;
  /** The latest runs, oldest first (any mode and hand), for the history of the piece. */
  history: Run[];
}

/** One finished run: percent, mode, hand and when (ms since 1970). */
export interface Run {
  p: number;
  m: 'wait' | 'tempo';
  h: Hand;
  t: number;
}

export const MAX_HISTORY = 20;

export interface HistoryStats {
  runs: number;
  best: number;
  /** Average of the latest 5 runs. */
  recentAverage: number;
  /** Average of the 5 runs before those, or null when there are fewer than 6. */
  earlierAverage: number | null;
}

const mean = (xs: Run[]) => Math.round(xs.reduce((s, r) => s + r.p, 0) / xs.length);

export function historyStats(pp: PieceProgress | undefined): HistoryStats | null {
  const h = pp?.history ?? [];
  if (!pp || h.length === 0) return null;
  const recent = h.slice(-5);
  const earlier = h.slice(-10, -5);
  return {
    runs: Math.max(pp.plays, h.length),
    best: Math.max(...h.map((r) => r.p)),
    recentAverage: mean(recent),
    earlierAverage: earlier.length ? mean(earlier) : null,
  };
}

export type Progress = Record<string, PieceProgress>;

export interface Result {
  mode: 'wait' | 'tempo';
  percent: number;
  /** Share of the written tempo (1 = as written); only tempo mode has one that matters. */
  speed: number;
  hand: Hand;
}

export const STARS_TO_UNLOCK = 2;

export function starsFor(r: Result): Stars {
  if (r.hand !== 'both') return 0;
  if (r.mode === 'wait') return r.percent >= 85 ? 2 : r.percent >= 40 ? 1 : 0;
  if (r.percent >= 85 && r.speed >= 0.75) return 3;
  if (r.percent >= 60) return 2;
  return r.percent >= 40 ? 1 : 0;
}

export const starsOf = (progress: Progress, pieceId: string): Stars => progress[pieceId]?.stars ?? 0;

/** The piece is open. Every piece on the path is, whatever the stars (the learner picks any piece to play or edit). */
export function isUnlocked(_progress: Progress, path: Piece[], pieceId: string): boolean {
  return path.some((p) => p.id === pieceId);
}

export interface Applied {
  progress: Progress;
  /** Stars the piece did not have before this result. */
  gained: number;
  stars: Stars;
  /** The piece this result opened, if any. */
  unlocked: Piece | null;
  /** The opened piece starts a new level. */
  newLevel: boolean;
  /** Every piece of this piece's level now has enough stars to open the next. */
  levelComplete: boolean;
}

/** Record a finished run. Does not change `progress`; returns the new one. */
export function applyResult(progress: Progress, path: Piece[], pieceId: string, r: Result, now = Date.now()): Applied {
  const before = progress[pieceId] ?? { stars: 0, bestWait: 0, bestTempo: 0, plays: 0, history: [] };
  const counts = r.hand === 'both';
  const earned = starsFor(r);
  const stars = Math.max(before.stars, earned) as Stars;
  const next: PieceProgress = {
    stars,
    bestWait: counts && r.mode === 'wait' ? Math.max(before.bestWait, r.percent) : before.bestWait,
    bestTempo: counts && r.mode === 'tempo' ? Math.max(before.bestTempo, r.percent) : before.bestTempo,
    plays: before.plays + 1,
    history: [...(before.history ?? []), { p: r.percent, m: r.mode, h: r.hand, t: now }].slice(-MAX_HISTORY),
  };
  const updated = { ...progress, [pieceId]: next };

  const i = path.findIndex((p) => p.id === pieceId);
  const following = path[i + 1];
  const unlocked =
    following && !isUnlocked(progress, path, following.id) && isUnlocked(updated, path, following.id) ? following : null;
  const piece = path[i];
  const sameLevel = path.filter((p) => piece && p.level === piece.level);
  const levelWasComplete = sameLevel.every((p) => starsOf(progress, p.id) >= STARS_TO_UNLOCK);
  const levelComplete = !levelWasComplete && sameLevel.every((p) => starsOf(updated, p.id) >= STARS_TO_UNLOCK);

  return {
    progress: updated,
    gained: stars - before.stars,
    stars,
    unlocked,
    newLevel: !!unlocked && !!piece && unlocked.level !== piece.level,
    levelComplete,
  };
}

export interface LevelStatus {
  unlocked: boolean;
  stars: number;
  maxStars: number;
  complete: boolean;
}

export function levelStatus(progress: Progress, path: Piece[], level: Level): LevelStatus {
  const stars = level.pieces.reduce((s, p) => s + starsOf(progress, p.id), 0);
  return {
    unlocked: isUnlocked(progress, path, level.pieces[0].id),
    stars,
    maxStars: level.pieces.length * 3,
    complete: level.pieces.every((p) => starsOf(progress, p.id) >= STARS_TO_UNLOCK),
  };
}

/** Where to continue: the first open piece that does not yet have enough stars (or the last piece). */
export function nextPiece(progress: Progress, path: Piece[]): Piece {
  return path.find((p) => isUnlocked(progress, path, p.id) && starsOf(progress, p.id) < STARS_TO_UNLOCK) ?? path[path.length - 1];
}

const KEY = 'pian.progress.v1';

export function loadProgress(storage: Storage = localStorage): Progress {
  try {
    const data: unknown = JSON.parse(storage.getItem(KEY) ?? '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const out: Progress = {};
    for (const [id, v] of Object.entries(data as Record<string, Partial<PieceProgress>>)) {
      if (v && typeof v.stars === 'number' && v.stars >= 0 && v.stars <= 3) {
        out[id] = {
          stars: Math.round(v.stars) as Stars,
          bestWait: Number(v.bestWait) || 0,
          bestTempo: Number(v.bestTempo) || 0,
          plays: Number(v.plays) || 0,
          history: Array.isArray(v.history)
            ? v.history
                .filter((r) => r && typeof r.p === 'number' && (r.m === 'wait' || r.m === 'tempo') && typeof r.t === 'number')
                .map((r) => ({ p: Math.round(r.p), m: r.m, h: r.h === 'right' || r.h === 'left' ? r.h : 'both', t: r.t }) as Run)
                .slice(-MAX_HISTORY)
            : [],
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveProgress(progress: Progress, storage: Storage = localStorage): boolean {
  try {
    storage.setItem(KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
