import { describe, expect, it } from 'vitest';
import { appendToken, noteToken, removeLast, spell, tidy , markSection, setLyrics, setLine, setArc, setFinger, listNotes, setAccidental } from './noteInput';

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

describe('fingering on chosen notes', () => {
  const text = 'C4q D4q | rq E4q+G4q';

  it('lists the notes, chords note by note, without rests', async () => {
    const { listNotes } = await import('./noteInput');
    expect(listNotes(text).map((n) => [n.bar, n.token, n.note, n.name])).toEqual([
      [0, 0, 0, 'C4'], [0, 1, 0, 'D4'], [1, 1, 0, 'E4'], [1, 1, 1, 'G4'],
    ]);
  });

  it('writes, circles and removes the number of one note only', async () => {
    const { listNotes, setFinger } = await import('./noteInput');
    const one = setFinger(text, { bar: 1, token: 1, note: 1 }, '3', true);
    expect(one).toBe('C4q D4q | rq E4q+G4q^3o');
    expect(listNotes(one)[3]).toMatchObject({ finger: '3', circled: true });
    expect(setFinger(one, { bar: 1, token: 1, note: 1 }, '5')).toBe('C4q D4q | rq E4q+G4q^5');
    expect(setFinger(one, { bar: 1, token: 1, note: 1 }, null)).toBe(text);
  });

  it('is drawn: the built score carries the numbers, circled ones inside a circle', async () => {
    const { buildPieceXml } = await import('./curriculum');
    const xml = buildPieceXml({ id: 't', title: 'T', tempo: 60, rh: 'C4h^1 E4h^3o' });
    expect(xml).toContain('<fingering>1</fingering>');
    expect(xml).toContain('<fingering>③</fingering>');
  });
});

describe('circling a note', () => {
  it('marks and unmarks one note, keeps the finger, and reaches the score', async () => {
    const { listNotes, setFinger, setMark } = await import('./noteInput');
    const at = { bar: 0, token: 0, note: 1 };
    const marked = setMark('C4h+E4h^3', at, true);
    expect(marked).toBe('C4h+E4h^3!');
    expect(listNotes(marked)[1]).toMatchObject({ name: 'E4', finger: '3', marked: true });
    expect(setFinger(marked, at, '5')).toBe('C4h+E4h^5!');
    expect(setMark(marked, at, false)).toBe('C4h+E4h^3');
    const { buildPieceXml } = await import('./curriculum');
    expect(buildPieceXml({ id: 't', title: 'T', tempo: 60, rh: 'C4h! E4h' })).toContain('<other-technical>circle</other-technical>');
  });
});

describe('editing a note picked on the score', () => {
  const at = { bar: 0, token: 0, note: 0 };

  it('knows the beat of every note, across bars', async () => {
    const { timedNotes } = await import('./noteInput');
    expect(timedNotes('C4q rq | D4h | E4q+G4q rq').map((n) => [n.name, n.start])).toEqual([
      ['C4', 0], ['D4', 2], ['E4', 4], ['G4', 4],
    ]);
  });

  it('changes the length and keeps the bar full', async () => {
    const { setLength } = await import('./noteInput');
    expect(setLength('C4h^2! D4h', at, 'q', false)).toBe('C4q^2! rq D4h');
    expect(setLength('C4q rq D4h', at, 'h', false)).toBe('C4h D4h');
    expect(setLength('C4q+E4q rh', at, 'q', true)).toBe('C4q.+E4q. rq rq'.replace('rq rq', 'rq re'));
    expect(() => setLength('C4q D4q', at, 'h', false)).toThrow(/Nu încape/);
  });

  it('moves a note up or down and removes it', async () => {
    const { transposeNote, removeNote } = await import('./noteInput');
    expect(transposeNote('C4q^1!+E4q D4q', at, 1)).toBe('C#4q^1!+E4q D4q');
    expect(transposeNote('A4q', at, 1, -1)).toBe('Bb4q');
    expect(removeNote('C4q.+E4q. D4q', { bar: 0, token: 0, note: 1 })).toBe('C4q. D4q');
    expect(removeNote('C4q. D4q', at)).toBe('rq. D4q');
  });
});

describe('rests on the score', () => {
  it('finds them by beat, fills them with a note and takes them away', async () => {
    const { timedRests, restToNote, removeRest, setLength } = await import('./noteInput');
    expect(timedRests('C4q rq | rh').map((r) => [r.bar, r.token, r.start])).toEqual([[0, 1, 1], [1, 0, 2]]);
    const at = { bar: 0, token: 1, note: 0 };
    expect(restToNote('C4q rq', at, 'B4')).toBe('C4q B4q');
    expect(removeRest('C4q^1 rq', at)).toBe('C4h^1');
    expect(setLength('C4h rh', at, 'q', false)).toBe('C4h rq rq');
    expect(() => removeRest('rh C4h', { bar: 0, token: 0, note: 0 })).toThrow(/pune notă/);
    expect(() => removeRest('C4q rs', at)).toThrow(/incompletă/);
  });
});

describe('key signature', () => {
  it('moves the notes that follow the signature and leaves the others', async () => {
    const { changeKey } = await import('./noteInput');
    expect(changeKey('F4q+C5q G4e^1o! rq | F#4q Bb3h', 0, 1)).toBe('F#4q+C5q G4e^1o! rq | F#4q Bb3h');
    expect(changeKey('F#4q C#5q F4q', 2, 0)).toBe('F4q C5q F4q');
    expect(changeKey('B4q E4q A4q', 0, -2)).toBe('Bb4q Eb4q A4q');
    expect(changeKey('F4q B4q', 0, 7)).toBe('F#4q B#4q');
  });
});

describe('moving the key signature and back', () => {
  it('gives every piece back as it was, one and two signs away', async () => {
    const { rekey } = await import('./noteInput');
    const { PATH } = await import('./curriculum');
    for (const piece of PATH) {
      const from = piece.spec.fifths ?? 0;
      for (const text of [piece.spec.rh, piece.spec.lh!]) {
        for (const step of [1, -1, 2, -2]) {
          const away = rekey(text, from, from + step, text, from);
          expect(rekey(away, from + step, from, text, from), `${piece.id} ${step}`).toBe(text);
        }
      }
    }
  });

  it('keeps fingering and lengths changed in between', async () => {
    const { rekey } = await import('./noteInput');
    expect(rekey('C#4h^1! D4h', 2, 1, 'C#4w', 1)).toBe('C#4h^1! D4h'.replace('C#4', 'C4')); // a changed bar just follows
    const up = rekey('C#4q F#4q', 1, 2, 'C#4q F#4q', 1);
    expect(rekey(up.replace('F#4q', 'F#4h^2'), 2, 1, 'C#4q F#4q', 1)).toBe('C#4q F#4h^2');
  });
});

describe('the number of the first bar', () => {
  it('is 0 for a pickup', async () => {
    const { firstBarNumber } = await import('./curriculum');
    expect(firstBarNumber('C4q | D4h.', [3, 4])).toBe(0);
    expect(firstBarNumber('C4h. | D4h.', [3, 4])).toBe(1);
  });
});

describe('an arc to the next note', () => {
  it('is kept by the other changes, and taken away again', async () => {
    const { listNotes, setArc, setFinger, setLength, setMark } = await import('./noteInput');
    const at = { bar: 0, token: 0, note: 0 };
    let text = setArc('C4q D4q', at, 's');
    text = setLength(setMark(setFinger(text, at, '2', true), at, true), at, 'e', false);
    expect(text).toBe('C4e^2o!~s re D4q');
    expect(listNotes(text)[0]).toMatchObject({ name: 'C4', finger: '2', circled: true, marked: true, arc: 's' });
    expect(setArc(text, at, null)).toBe('C4e^2o! re D4q');
  });
});

describe('circling a section', () => {
  it('circles the notes of both hands between two beats, then takes the circles away', () => {
    const [rh, lh] = markSection(['C4q+E4q D4q | E4q~s F4q', 'C3h | C3h'], 1, 3);
    expect([rh, lh]).toEqual(['C4q+E4q D4q! | E4q!~s F4q', 'C3h | C3h!']);
    expect(markSection([rh, lh], 1, 3)).toEqual(['C4q+E4q D4q | E4q~s F4q', 'C3h | C3h']);
  });
});

describe('text under the notes', () => {
  it('spreads the syllables over the notes that are struck, and takes one away', () => {
    const text = 'C4q+E4q~s D4q+E4q F4h';
    const written = setLyrics({}, 'rh', text, 0, 1, 'Glo-ri e');
    expect(written).toEqual({ 'rh:0': ['', 'Glo-', '', ''], 'rh:2': ['', 'ri', '', ''] });
    expect(setLyrics(written, 'rh', text, 0, 1, '')).toEqual({ 'rh:2': ['', 'ri', '', ''] });
  });
});

describe('the line over a note', () => {
  it('is kept through a new finger and a new arc, and is taken away', () => {
    const at = { bar: 0, token: 0, note: 0 };
    const lined = setLine('C4q~s D4q', at, true);
    expect(lined).toBe("C4q'~s D4q");
    const changed = setArc(setFinger(lined, at, '2'), at, 'j');
    expect(changed).toBe("C4q^2'~j D4q");
    expect(listNotes(changed)[0]).toMatchObject({ name: 'C4', finger: '2', lined: true, arc: 'j' });
    expect(setLine(changed, at, false)).toBe('C4q^2~j D4q');
  });
});

describe('sharp, flat and natural', () => {
  it('changes every tied piece of a held note, and only that note', () => {
    const text = 'F4q~s+A4q F4q+B4q F4h';
    expect(setAccidental(text, { bar: 0, token: 0, note: 0 }, '#')).toBe('F#4q~s+A4q F#4q+B4q F4h');
    expect(setAccidental('Eb3q D3q', { bar: 0, token: 0, note: 0 }, '', -3)).toBe('E3q D3q');
    const forced = setAccidental('C4q~s D4q', { bar: 0, token: 0, note: 0 }, '');
    expect(forced).toBe('C4q=~s D4q');
    expect(setAccidental(forced, { bar: 0, token: 0, note: 0 }, '')).toBe('C4q~s D4q');
  });
});
