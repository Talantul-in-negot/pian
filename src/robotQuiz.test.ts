import { describe, expect, it } from 'vitest';
import { PATH } from './curriculum';
import { firstNote, keyText, pieceQuestions, quizSets } from './robotQuiz';

const right = (id: string, part: string) => {
  const q = pieceQuestions(PATH.find((p) => p.id === id)!).find((x) => x.q.includes(part))!;
  return q.options ? q.options[q.answer as number] : q.answer;
};

describe('robot quiz', () => {
  it('reads the key signature', () => {
    expect([0, 1, -1, 2, -2].map(keyText)).toEqual(['niciun diez și niciun bemol', 'un diez (Fa)', 'un bemol (Si)', '2 diezi (Fa, Do)', '2 bemoli (Si, Mi)']);
  });
  it('takes the melody note of a chord for the right hand, the lowest for the left, and skips rests', () => {
    expect(firstNote('F4q+A4q | C4q', 'top')).toEqual({ name: 'La', chord: true });
    expect(firstNote('rq | Bb3h+F4h', 'low')).toEqual({ name: 'Si bemol', chord: true });
    expect(firstNote('rq', 'low')).toBeNull();
  });
  it('answers from the pieces themselves', () => {
    expect(right('my-bonnie', 'Ce măsură')).toBe('3/4');
    expect(right('my-bonnie', 'anacruză')).toBe(true);
    expect(right('ingeri-mii', 'anacruză')).toBe(false);
    expect(right('ingeri-mii', 'la cheie')).toBe('un bemol (Si)');
    expect(right('cantati-toti', 'la cheie')).toBe('2 diezi (Fa, Do)');
    expect(right('cantati-toti', 'mâna dreaptă')).toBe('Re');
    expect(right('we-wish', 'mâna stângă')).toBe('Si');
  });
  it('every question has distinct options and a section', () => {
    const sets = quizSets(PATH);
    expect(sets).toHaveLength(PATH.length + 1);
    for (const q of sets.flatMap((s) => s.intrebari())) {
      expect(q.sec).toBeTruthy();
      if (q.type === 'mcq') { expect(new Set(q.options).size, q.q).toBe(q.options!.length); expect(q.options!.length, q.q).toBeGreaterThanOrEqual(3); }
    }
    for (const s of sets) expect(s.reguli().every((r) => r.text)).toBe(true);
  });
});
