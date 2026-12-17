/** The user's score library, kept in this browser's localStorage (nothing leaves the device). */

export interface ScoreRecord {
  id: string;
  title: string;
  xml: string;
  noteCount: number;
  addedAt: number;
}

const KEY = 'pian.scores.v1';

export function loadScores(storage: Storage = localStorage): ScoreRecord[] {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (r): r is ScoreRecord =>
        !!r && typeof r.id === 'string' && typeof r.title === 'string' && typeof r.xml === 'string',
    );
  } catch {
    return [];
  }
}

/** Returns false when the browser refuses to store it (usually: storage full). */
export function saveScores(scores: ScoreRecord[], storage: Storage = localStorage): boolean {
  try {
    storage.setItem(KEY, JSON.stringify(scores));
    return true;
  } catch {
    return false;
  }
}
