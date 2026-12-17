// @vitest-environment jsdom
import { zipSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { SAMPLE_XML } from './sample';
import { extractXml, measureNumbers, parseMusicXml, ScoreError, sliceMeasures } from './score';

const wrap = (body: string, divisions = 1) =>
  `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"/></part-list><part id="P1">` +
  `<measure number="1"><attributes><divisions>${divisions}</divisions></attributes>${body}</measure></part></score-partwise>`;
const n = (step: string, oct: number, dur: number, extra = '') =>
  `<note>${extra}<pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>${dur}</duration></note>`;

describe('parseMusicXml', () => {
  it('reads the built-in sample: both hands, tempo, title, length', () => {
    const s = parseMusicXml(SAMPLE_XML);
    expect(s.title).toBe('Twinkle, Twinkle (exemplu)');
    expect(s.tempo).toBe(80);
    expect(s.measures).toBe(4);
    expect(s.totalBeats).toBe(16);
    const rh = s.notes.filter((x) => x.staff === 1);
    const lh = s.notes.filter((x) => x.staff === 2);
    expect(rh).toHaveLength(14);
    expect(lh).toHaveLength(5);
    expect(rh.slice(0, 4).map((x) => x.midi)).toEqual([60, 60, 67, 67]);
    expect(rh[2].start).toBe(2); // third quarter note of the first measure
    expect(lh[0]).toMatchObject({ midi: 48, start: 0, duration: 4 }); // backup put the left hand at beat 0
    expect(lh[1]).toMatchObject({ midi: 53, start: 4 });
  });

  it('computes pitches with accidentals and octaves', () => {
    const s = parseMusicXml(wrap(n('C', 4, 1) + `<note><pitch><step>F</step><alter>1</alter><octave>5</octave></pitch><duration>1</duration></note>` + `<note><pitch><step>B</step><alter>-1</alter><octave>3</octave></pitch><duration>1</duration></note>`));
    // C4 = 60, F#5 = 78, Bb3 = 58, in written order
    expect(s.notes.map((x) => x.midi)).toEqual([60, 78, 58]);
  });

  it('puts chord notes on the same beat and advances time once', () => {
    const s = parseMusicXml(wrap(n('C', 4, 2) + n('E', 4, 2, '<chord/>') + n('G', 4, 2, '<chord/>') + n('D', 4, 2)));
    expect(s.notes.filter((x) => x.start === 0).map((x) => x.midi)).toEqual([60, 64, 67]);
    expect(s.notes.find((x) => x.midi === 62)?.start).toBe(2);
  });

  it('respects divisions, rests, forward and skips grace notes', () => {
    const body =
      n('C', 4, 2) + // a quarter when divisions = 2
      `<note><rest/><duration>2</duration></note>` +
      `<note><grace/><pitch><step>D</step><octave>4</octave></pitch></note>` +
      `<forward><duration>2</duration></forward>` +
      n('E', 4, 4);
    const s = parseMusicXml(wrap(body, 2));
    expect(s.notes.map((x) => [x.midi, x.start, x.duration])).toEqual([
      [60, 0, 1],
      [64, 3, 2], // note 1 beat + rest 1 beat + forward 1 beat
    ]);
  });

  it('merges tied notes into one longer note, also across measures', () => {
    const xml =
      `<score-partwise><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>` +
      n('C', 4, 4, '<tie type="start"/>') +
      `</measure><measure number="2">` +
      n('C', 4, 2, '<tie type="stop"/>') +
      n('D', 4, 2) +
      `</measure></part></score-partwise>`;
    const s = parseMusicXml(xml);
    expect(s.notes).toHaveLength(2);
    expect(s.notes[0]).toMatchObject({ midi: 60, start: 0, duration: 6 });
    expect(s.notes[1]).toMatchObject({ midi: 62, start: 6 });
    expect(s.measures).toBe(2);
  });

  it('numbers notes by the printed measure number, so a pickup measure is 0', () => {
    const m = (no: string, body: string) =>
      `<measure number="${no}"><attributes><divisions>1</divisions></attributes>${body}</measure>`;
    const xml = `<score-partwise><part id="P1">${m('0', n('C', 4, 1))}${m('1', n('D', 4, 4))}${m('2a', n('E', 4, 4))}</part></score-partwise>`;
    expect(parseMusicXml(xml).notes.map((x) => [x.midi, x.measure])).toEqual([
      [60, 0],
      [62, 1],
      [64, 3], // a non-numeric label falls back to the position
    ]);
  });

  it('reads the time signature as quarter-note beats per measure', () => {
    const withTime = (beats: string, unit: string) =>
      `<score-partwise><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>${beats}</beats><beat-type>${unit}</beat-type></time></attributes>${n('C', 4, 1)}</measure></part></score-partwise>`;
    expect(parseMusicXml(withTime('3', '4')).beatsPerBar).toBe(3);
    expect(parseMusicXml(withTime('6', '8')).beatsPerBar).toBe(3);
    expect(parseMusicXml(withTime('2+3', '4')).beatsPerBar).toBe(4); // unreadable: default
    expect(parseMusicXml(SAMPLE_XML).beatsPerBar).toBe(4);
    expect(parseMusicXml(wrap(n('C', 4, 1))).beatsPerBar).toBe(4);
  });

  it('uses the default tempo and the fallback title when there are none', () => {
    const s = parseMusicXml(wrap(n('C', 4, 1)), 'Piesa mea');
    expect(s.tempo).toBe(100);
    expect(s.title).toBe('Piesa mea');
  });

  it('rejects broken or foreign files with a clear error', () => {
    expect(() => parseMusicXml('not xml at all <<<')).toThrow(ScoreError);
    expect(() => parseMusicXml('<html><body/></html>')).toThrow(/MusicXML/);
    expect(() => parseMusicXml('<score-timewise/>')).toThrow(/timewise/);
  });
});

describe('extractXml', () => {
  it('returns plain xml text as is', () => {
    expect(extractXml(strToU8('<a/>'), 'x.musicxml')).toBe('<a/>');
  });

  it('opens a .mxl through its container.xml', () => {
    const container = `<container><rootfiles><rootfile full-path="score/main.xml"/></rootfiles></container>`;
    const mxl = zipSync({
      'META-INF/container.xml': strToU8(container),
      'score/main.xml': strToU8(SAMPLE_XML),
    });
    expect(parseMusicXml(extractXml(mxl, 'piece.mxl')).notes).toHaveLength(19);
  });

  it('reports a corrupt .mxl', () => {
    expect(() => extractXml(strToU8('this is not a zip'), 'x.mxl')).toThrow(ScoreError);
  });
});

describe('a passage of a piece', () => {
  it('keeps only the chosen measures and starts them at beat 0', async () => {
    const { buildPieceXml } = await import('./curriculum');
    const score = parseMusicXml(buildPieceXml({ id: 't', title: 'T', tempo: 60, rh: 'C4w | D4w | E4w | F4w' }));
    expect(measureNumbers(score)).toEqual([1, 2, 3, 4]);
    const part = sliceMeasures(score, 2, 3);
    expect(part.notes.map((n) => [n.midi, n.start])).toEqual([[62, 0], [64, 4]]);
    expect(part.totalBeats).toBe(8);
    expect(part.measures).toBe(2);
  });
});
