// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { arcsIn } from './circles';
import { buildPieceXml } from './curriculum';
import { parseMusicXml } from './score';
import { addNoteNames } from './scoreNames';

const base = { id: 't', title: 't', tempo: 60 };

describe('arcs on the score', () => {
  it('reaches further with a number, over the bar line, and two arcs can cross', () => {
    const arcs = arcsIn(buildPieceXml({ ...base, rh: 'C4q~s4 D4q~j2 E4q F4q | G4w' }));
    expect(arcs.map((a) => [a.from, a.to, a.fromMidi, a.toMidi, a.above])).toEqual([
      [0, 4, 60, 67, true],
      [1, 3, 62, 65, false],
    ]);
  });

  it('goes bass to bass and top to top between two chords, and stays when note names are shown', () => {
    const xml = buildPieceXml({ ...base, rh: 'F4h~j+A4h~s A4h+C5h' });
    expect(arcsIn(xml).map((a) => [a.fromMidi, a.toMidi, a.above])).toEqual([
      [65, 69, false],
      [69, 72, true],
    ]);
    expect(arcsIn(addNoteNames(xml))).toHaveLength(2);
  });

  it('slurs two pitches and ties two of the same, which are then struck once', () => {
    expect(parseMusicXml(buildPieceXml({ ...base, rh: 'C4h~s D4h | E4w' })).notes).toHaveLength(3);
    const tie = buildPieceXml({ ...base, rh: 'C4h D4h~j | D4w' }); // over the bar line
    expect(arcsIn(tie)).toHaveLength(1);
    expect(parseMusicXml(tie).notes.map((n) => [n.midi, n.start, n.duration])).toEqual([[60, 0, 2], [62, 2, 6]]);
  });

  it('writes a tied upper note over a moving bass as one dotted note, struck once', () => {
    const xml = buildPieceXml({ ...base, rh: 'C5w', lh: 'C3q~j+C4q~s D3e+C4e E3e+C4e F3h+C4h' });
    expect(arcsIn(xml).map((a) => a.flags?.map((f) => f[1]))).toEqual([[50, 52]]); // the slur in the bass; D and E keep their flags
    expect(xml).toContain('<type>quarter</type><dot/>');
    expect(parseMusicXml(xml).notes.filter((n) => n.midi === 60).map((n) => [n.start, n.duration])).toEqual([[0, 1.5], [1.5, 0.5], [2, 2]]);
  });
});
