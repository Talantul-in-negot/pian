// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

describe('arcs on the score', () => {
  it('reaches further with a number, over the bar line, and two arcs can cross', async () => {
    const { buildPieceXml } = await import('./curriculum');
    const xml = buildPieceXml({ id: 't', title: 't', tempo: 60, rh: 'C4q~s4 D4q~j2 E4q F4q | G4w' });
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const slurs = Array.from(doc.querySelectorAll('note')).map((n) => Array.from(n.querySelectorAll('slur')).map((s) => `${s.getAttribute('type')}${s.getAttribute('number')}`).join());
    expect(slurs).toEqual(['start1', 'start2', '', 'stop2', 'stop1']);
  });

  it('slurs two pitches and ties two of the same, which are then struck once', async () => {
    const { buildPieceXml } = await import('./curriculum');
    const { parseMusicXml } = await import('./score');
    const base = { id: 't', title: 't', tempo: 60 };
    const slur = buildPieceXml({ ...base, rh: 'C4h~s D4h | E4w' });
    expect(slur).toContain('<slur type="start" number="1" placement="above"/>');
    expect(parseMusicXml(slur).notes).toHaveLength(3);
    const tie = buildPieceXml({ ...base, rh: 'C4h D4h~j | D4w' }); // over the bar line
    expect(tie).toContain('orientation="under"');
    expect(parseMusicXml(tie).notes.map((n) => [n.midi, n.start, n.duration])).toEqual([[60, 0, 2], [62, 2, 6]]);
  });
});
