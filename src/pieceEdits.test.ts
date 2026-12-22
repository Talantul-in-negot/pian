import { describe, expect, it } from 'vitest';
import { pieceById } from './curriculum';
import { loadEdits, saveEdits, withEdit } from './pieceEdits';

const memory = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) } as Storage;
};

describe('piece edits', () => {
  const piece = pieceById('ingeri-mii')!; // 4/4, so the whole notes below fill a measure

  it('applies an edit to the notes and the tempo', () => {
    const edited = withEdit(piece, { rh: 'C4w | D4w', lh: undefined, tempo: 50 });
    expect(edited.tempo).toBe(50);
    expect(edited.spec.rh).toBe('C4w | D4w');
    expect(edited.xml).not.toBe(piece.xml);
    expect(withEdit(piece, undefined)).toBe(piece);
  });

  it('ignores an edit that no longer builds', () => {
    expect(withEdit(piece, { rh: 'C4q | nonsense', tempo: 60 })).toBe(piece);
  });

  it('saves and loads edits, and survives junk in storage', () => {
    const s = memory();
    const edits = { [piece.id]: { rh: 'C4w', tempo: 60 } };
    expect(saveEdits(edits, s)).toBe(true);
    expect(loadEdits(s)).toEqual(edits);
    s.setItem('pian.edits.v1', '{"a":{"rh":5},"b":{"rh":"C4w","tempo":70}}');
    expect(Object.keys(loadEdits(s))).toEqual(['b']);
    s.setItem('pian.edits.v1', 'not json');
    expect(loadEdits(s)).toEqual({});
  });
});

describe('a left hand taken away', () => {
  it('stays away after a reload', () => {
    const s = memory();
    const piece = pieceById('ingeri-mii')!;
    saveEdits({ [piece.id]: { rh: 'C4w | D4w', lh: '', tempo: 60 } }, s);
    const loaded = withEdit(piece, loadEdits(s)[piece.id]);
    expect(loaded.spec.rh).toBe('C4w | D4w');
    expect(loaded.spec.lh).toBe('');
  });
});
