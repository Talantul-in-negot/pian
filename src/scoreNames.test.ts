// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { addNoteNames } from './scoreNames';

const note = (step: string, extra = '', alter = '') =>
  `<note>${extra}<pitch><step>${step}</step>${alter}<octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>`;
const wrap = (body: string) =>
  `<?xml version="1.0"?><score-partwise><part id="P1"><measure number="1">${body}</measure></part></score-partwise>`;

const lyrics = (xml: string) =>
  Array.from(new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('text')).map((t) => t.textContent);

describe('addNoteNames', () => {
  it('names the notes in solfège, with sharps and flats', () => {
    const xml = addNoteNames(wrap(note('C') + note('G') + note('F', '', '<alter>1</alter>') + note('B', '', '<alter>-1</alter>')));
    expect(lyrics(xml)).toEqual(['Do', 'Sol', 'Fa#', 'Sib']);
  });

  it('puts a chord on one lyric and skips rests', () => {
    const rest = '<note><rest/><duration>1</duration></note>';
    const xml = addNoteNames(wrap(note('C') + note('E', '<chord/>') + rest + note('D')));
    expect(lyrics(xml)).toEqual(['Do/Mi', 'Re']);
  });

  it('replaces lyrics already in the score', () => {
    const old = '<lyric><text>la</text></lyric>';
    const n = `<note><pitch><step>A</step><octave>4</octave></pitch><duration>1</duration>${old}</note>`;
    expect(lyrics(addNoteNames(wrap(n)))).toEqual(['La']);
  });

  it('returns broken XML unchanged', () => {
    expect(addNoteNames('<not xml')).toBe('<not xml');
  });
});
