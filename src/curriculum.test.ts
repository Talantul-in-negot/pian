// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { buildPieceXml, LEVELS, PATH, pieceById } from './curriculum';
import { KEY_RANGE } from './midi';
import { parseMusicXml } from './score';

describe('the learning path', () => {
  it('has levels numbered 1..n, each with pieces, and unique piece ids', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(LEVELS.map((_, i) => i + 1));
    expect(LEVELS.every((l) => l.pieces.length > 0)).toBe(true);
    const ids = PATH.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PATH.every((p) => p.level >= 1)).toBe(true);
  });

  it('builds every piece into MusicXML that the app can read and the organ can play', () => {
    for (const piece of PATH) {
      const score = parseMusicXml(piece.xml);
      expect(score.title, piece.id).toBe(piece.title);
      expect(score.tempo, piece.id).toBe(piece.tempo);
      expect(score.notes.length, piece.id).toBeGreaterThan(4);
      for (const n of score.notes) {
        expect(n.midi, `${piece.id} note ${n.midi}`).toBeGreaterThanOrEqual(KEY_RANGE.low);
        expect(n.midi, `${piece.id} note ${n.midi}`).toBeLessThanOrEqual(KEY_RANGE.high);
      }
      // every measure is full: the piece ends exactly on a bar line (a piece with an anacrusis is one short bar longer)
      if (!piece.xml.includes('implicit="yes"')) expect(score.totalBeats % score.beatsPerBar, piece.id).toBe(0);
    }
  });

  it('keeps the first level to the right hand, and later levels use both', () => {
    const first = parseMusicXml(LEVELS[0].pieces[0].xml);
    expect(first.notes.every((n) => n.staff === 1)).toBe(true);
    const second = parseMusicXml(LEVELS[1].pieces[1].xml);
    expect(new Set(second.notes.map((n) => n.staff))).toEqual(new Set([1, 2]));
  });

  it('reads a known tune correctly (Mary had a little lamb)', () => {
    const s = parseMusicXml(pieceById('mary')!.xml);
    expect(s.measures).toBe(8);
    expect(s.totalBeats).toBe(32);
    expect(s.notes.slice(0, 4).map((n) => n.midi)).toEqual([64, 62, 60, 62]); // E D C D
    expect(s.notes[s.notes.length - 1]).toMatchObject({ midi: 60, duration: 4 }); // final C, whole note
  });

  it('writes dotted rhythms, the 3/4 time signature and the sharp', () => {
    const ode = parseMusicXml(pieceById('ode-bucuriei')!.xml);
    const dotted = ode.notes.filter((n) => n.staff === 1 && n.duration === 1.5);
    expect(dotted).toHaveLength(2); // one in each half
    expect(parseMusicXml(pieceById('vals-mic')!.xml).beatsPerBar).toBe(3);
    expect(parseMusicXml(pieceById('scara-sol')!.xml).notes.some((n) => n.midi === 78)).toBe(true); // F#5
  });
});

describe('the notation', () => {
  const spec = { id: 't', title: 'T', tempo: 60 };

  it('rejects a measure with the wrong number of beats, naming it', () => {
    expect(() => buildPieceXml({ ...spec, rh: 'C4q C4q C4q C4q | C4q C4q C4q' })).toThrow(/măsura 2.*3 timpi, trebuie 4/);
  });

  it('rejects unknown notes, a dotted eighth and chords of mixed lengths', () => {
    expect(() => buildPieceXml({ ...spec, rh: 'H4q C4q C4h' })).toThrow(/necunoscută/);
    expect(() => buildPieceXml({ ...spec, rh: 'C4e. C4q C4h' })).toThrow(/suportată/);
    expect(() => buildPieceXml({ ...spec, rh: 'C4q+E4h C4h C4q' })).toThrow(/aceeași durată/);
  });

  it('rejects hands with different numbers of measures', () => {
    expect(() => buildPieceXml({ ...spec, rh: 'C4w | C4w', lh: 'C3w' })).toThrow(/alt număr de măsuri/);
  });

  it('writes chords and rests', () => {
    const score = parseMusicXml(buildPieceXml({ ...spec, rh: 'C4h+E4h rq rq | C4w' }));
    expect(score.notes.filter((n) => n.start === 0).map((n) => n.midi)).toEqual([60, 64]);
    expect(score.notes.find((n) => n.start === 4)).toMatchObject({ midi: 60 }); // the two rests took beats 2 and 3
  });
});

describe('anacrusis', () => {
  const base = { id: 't', title: 'T', tempo: 80, time: [3, 4] as [number, number] };

  it('lets the first measure be short, and numbers it 0', () => {
    const xml = buildPieceXml({ ...base, rh: 'C4q | D4q E4q F4q', lh: 'rq | C3h.' });
    expect(xml).toContain('<measure number="0" implicit="yes">');
    expect(xml).toContain('<measure number="1">');
    const score = parseMusicXml(xml);
    expect(score.notes.map((n) => [n.midi, n.start])).toEqual([[48 + 12, 0], [50 + 12, 1], [52 + 12, 2], [53 + 12, 3], [48, 1]].sort((a, b) => a[1] - b[1] || a[0] - b[0]));
  });

  it('still rejects a short later measure, and different first bars in the two hands', () => {
    expect(() => buildPieceXml({ ...base, rh: 'C4q | D4q E4q' })).toThrow(/măsura 2/);
    expect(() => buildPieceXml({ ...base, rh: 'C4q | D4q E4q F4q', lh: 'rh | C3h.' })).toThrow(/prima măsură/);
  });
});
