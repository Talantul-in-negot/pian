import { buildPieceXml, type Piece, type PieceSpec } from './curriculum';

/** The user's own changes to the pieces of the learning path, kept in this browser only. */
export type Edit = Pick<PieceSpec, 'rh' | 'lh' | 'tempo' | 'fifths' | 'circledKey' | 'lyrics'>;
export type Edits = Record<string, Edit>;

const KEY = 'pian.edits.v1';

const isLyrics = (v: unknown) =>
  !!v && typeof v === 'object' && Object.values(v).every((rows) => Array.isArray(rows) && rows.every((word) => typeof word === 'string'));

const isEdit = (v: unknown): v is Edit => {
  const e = v as Edit | null;
  return !!e && typeof e.rh === 'string' && (e.lh === undefined || typeof e.lh === 'string') && Number.isFinite(e.tempo) && (e.fifths === undefined || (Number.isInteger(e.fifths) && Math.abs(e.fifths) <= 7)) && (e.lyrics === undefined || isLyrics(e.lyrics));
};

export function loadEdits(storage: Storage = localStorage): Edits {
  try {
    const raw: unknown = JSON.parse(storage.getItem(KEY) ?? '{}');
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => isEdit(v)));
  } catch {
    return {};
  }
}

/** False when the browser refuses to store it (full disk, private mode). */
export function saveEdits(edits: Edits, storage: Storage = localStorage): boolean {
  try {
    storage.setItem(KEY, JSON.stringify(edits));
    return true;
  } catch {
    return false;
  }
}

/** The piece with the user's edit applied; an edit that no longer builds is ignored. */
export function withEdit(piece: Piece, edit: Edit | undefined): Piece {
  if (!edit) return piece;
  try {
    const spec = { ...piece.spec, ...edit };
    return { ...piece, spec, tempo: spec.tempo, xml: buildPieceXml(spec) };
  } catch {
    return piece;
  }
}

export const MIN_TEMPO = 30;
export const MAX_TEMPO = 200;
