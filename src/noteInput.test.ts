import { describe, expect, it } from 'vitest';
import { appendToken, noteToken, removeLast, spell, tidy } from './noteInput';

describe('writing notes by playing', () => {
  it('spells a key with sharps or flats after the key signature', () => {
    expect(spell(60)).toBe('C4');
    expect(spell(66, 2)).toBe('F#4');
    expect(spell(70, -1)).toBe('Bb4');
  });

  it('makes a note, a chord (lowest first) or a rest', () => {
    expect(noteToken([62], 'q', false)).toBe('D4q');
    expect(noteToken([66, 62], 'e', true, 2)).toBe('D4e.+F#4e.');
    expect(noteToken([], 'h', false)).toBe('rh');
  });

  it('closes a bar when it is full, and starts the next one without a stray bar line', () => {
    let t = '';
    t = appendToken(t, 'C4q', [2, 4]);
    expect(t).toBe('C4q');
    t = appendToken(t, 'D4q', [2, 4]);
    expect(t).toBe('C4q D4q |');
    t = appendToken(t, 'E4h', [2, 4]);
    expect(t).toBe('C4q D4q | E4h |');
    expect(tidy(t)).toBe('C4q D4q | E4h');
  });

  it('counts dotted notes and sixteenths in the bar', () => {
    let t = appendToken('', 'D5q', [2, 4]);
    t = appendToken(t, 'C5e.', [2, 4]);
    t = appendToken(t, 'B4s', [2, 4]);
    expect(t).toBe('D5q C5e. B4s |');
  });

  it('removes the last note, reopening a closed bar', () => {
    expect(removeLast('C4q D4q |')).toBe('C4q');
    expect(removeLast('C4q D4q | E4h')).toBe('C4q D4q |');
    expect(removeLast('C4q')).toBe('');
    expect(removeLast('')).toBe('');
  });
});

describe('writing only a section', () => {
  it('replaces the chosen bars and keeps the others', async () => {
    const { replaceBars, bars } = await import('./noteInput');
    expect(bars('C4q D4q | E4h |')).toEqual(['C4q D4q', 'E4h']);
    expect(replaceBars('A4h | B4h | C5h | D5h', 2, 3, 'E4q F4q | G4h')).toBe('A4h | E4q F4q | G4h | D5h');
    expect(replaceBars('A4h | B4h', 2, 2, 'E4h |')).toBe('A4h | E4h');
    expect(replaceBars('A4h | B4h', 2, 2, '')).toBe('A4h');
  });
});
