import { beatsPerBarOf, firstBarNumber, type Piece } from './curriculum';

/**
 * The questions the shared robot asks ("Întreabă-mă tu", the plan for a test), in the format of the shared player
 * (shared/exercitii.v1.js). One set of basic theory, then one per piece, read from the piece itself (its bar, key and notes).
 */
export interface QuizQuestion {
  type: 'mcq' | 'tf';
  q: string;
  options?: string[];
  answer: number | boolean;
  why?: string;
  /** The section in the statistics: the piece, as for a finished run. */
  sec: string;
}
export interface QuizSet {
  nume: string;
  intrebari: () => QuizQuestion[];
  reguli: () => { titlu: string; text: string }[];
}

const NAMES: Record<string, string> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const ORDER = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARPS = ['Fa', 'Do', 'Sol', 'Re', 'La', 'Mi', 'Si'];

/** What is written at the clef for a key signature: "niciun diez și niciun bemol", "un bemol (Si)", "2 diezi (Fa, Do)". */
export function keyText(fifths = 0): string {
  if (!fifths) return 'niciun diez și niciun bemol';
  const n = Math.abs(fifths);
  const notes = (fifths > 0 ? SHARPS : [...SHARPS].reverse()).slice(0, n).join(', ');
  return `${n === 1 ? 'un' : n} ${fifths > 0 ? (n === 1 ? 'diez' : 'diezi') : n === 1 ? 'bemol' : 'bemoli'} (${notes})`;
}

/** The first note a hand plays: the top one of a chord for the right hand (the melody), the lowest for the left. */
export function firstNote(hand: string, which: 'top' | 'low'): { name: string; chord: boolean } | null {
  const token = hand.split(/[\s|]+/).find((t) => /^[A-G]/.test(t));
  if (!token) return null;
  const notes = token.split('+').map((t) => /^([A-G])([#b]?)(\d)/.exec(t)).filter((m) => m !== null)
    .map((m) => ({ name: NAMES[m[1]] + (m[2] === '#' ? ' diez' : m[2] === 'b' ? ' bemol' : ''), pitch: Number(m[3]) * 12 + SEMITONE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) }));
  notes.sort((a, b) => (which === 'top' ? b.pitch - a.pitch : a.pitch - b.pitch));
  return notes[0] ? { name: notes[0].name, chord: notes.length > 1 } : null;
}

/** The right answer first (the player shuffles them), then three others. */
const choice = (q: string, right: string, others: string[], sec: string, why?: string): QuizQuestion => ({
  type: 'mcq', q, options: [right, ...others.filter((x) => x !== right).slice(0, 3)], answer: 0, sec, ...(why ? { why } : {}),
});
const otherNotes = (name: string): string[] => {
  const i = ORDER.indexOf(name.split(' ')[0]);
  return [1, 2, 4].map((k) => ORDER[(i + k) % 7]);
};

const THEORY = 'Note și durate';
const LETTERS = Object.entries(NAMES);
function theory(): QuizQuestion[] {
  return [
    ...LETTERS.map(([letter, name]) => choice(`Ce notă este ${letter}?`, name, otherNotes(name), THEORY, `Literele notelor: ${LETTERS.map(([l, n]) => `${l} = ${n}`).join(', ')}.`)),
    choice('Câte pătrimi ține o doime?', '2', ['1', '3', '4'], THEORY),
    choice('Câte pătrimi ține o notă întreagă?', '4', ['1', '2', '3'], THEORY),
    choice('Câte optimi intră într-o pătrime?', '2', ['1', '3', '4'], THEORY),
    choice('Câte șaisprezecimi intră într-o pătrime?', '4', ['2', '3', '8'], THEORY),
    choice('Câte pătrimi ține o doime cu punct?', '3', ['2', '4', '5'], THEORY, 'Punctul adaugă jumătate din durata notei: 2 + 1 = 3.'),
    choice('Ce face un diez pus înaintea unei note?', 'o urcă un semiton', ['o coboară un semiton', 'o face mai lungă', 'o face mai tare'], THEORY),
    choice('Ce face un bemol pus înaintea unei note?', 'o coboară un semiton', ['o urcă un semiton', 'o face mai scurtă', 'o face mai încet'], THEORY),
    choice('În ce cheie sunt scrise de obicei notele mâinii drepte?', 'cheia sol', ['cheia fa', 'cheia do'], THEORY),
    choice('În ce cheie sunt scrise de obicei notele mâinii stângi?', 'cheia fa', ['cheia sol', 'cheia do'], THEORY),
  ];
}
const theoryRules = () => [
  { titlu: 'Literele notelor', text: LETTERS.map(([l, n]) => `${l} = ${n}`).join(', ') + '.' },
  { titlu: 'Duratele', text: 'Nota întreagă ține 4 pătrimi, doimea 2, pătrimea 1, optimea o jumătate, șaisprezecimea un sfert. Punctul adaugă jumătate din durata notei.' },
  { titlu: 'Diez și bemol', text: 'Diezul urcă nota un semiton, bemolul o coboară un semiton.' },
  { titlu: 'Cheile', text: 'De obicei, mâna dreaptă citește în cheia sol, iar stânga în cheia fa.' },
];

export function pieceQuestions(piece: Piece): QuizQuestion[] {
  const { spec, title } = piece;
  const time = spec.time ?? [4, 4];
  const bar = time.join('/');
  const pickup = firstBarNumber(spec.rh, spec.time) === 0;
  const right = firstNote(spec.rh, 'top');
  const left = spec.lh ? firstNote(spec.lh, 'low') : null;
  const out = [
    choice(`Ce măsură are „${title}”?`, bar, ['2/4', '3/4', '4/4', '6/8'], title),
    choice(`Câte pătrimi are o măsură întreagă la „${title}”?`, String(beatsPerBarOf(spec.time)), ['2', '3', '4', '5'], title, `Măsura este ${bar}.`),
    choice(`Ce scrie la cheie la „${title}”?`, keyText(spec.fifths), [0, 1, -1, 2].map(keyText), title),
    {
      type: 'tf' as const, q: `„${title}” începe cu o măsură incompletă (anacruză).`, answer: pickup, sec: title,
      why: pickup ? 'Prima măsură are mai puțini timpi decât celelalte.' : 'Prima măsură are toți timpii.',
    },
  ];
  if (right) out.push(choice(`Cu ce notă începe mâna dreaptă la „${title}”?${right.chord ? ' (cea mai de sus)' : ''}`, right.name, otherNotes(right.name), title));
  if (left) out.push(choice(`Cu ce notă începe mâna stângă la „${title}”?${left.chord ? ' (cea mai de jos)' : ''}`, left.name, otherNotes(left.name), title));
  return out;
}
export function pieceSummary(piece: Piece): string {
  const { spec } = piece;
  const right = firstNote(spec.rh, 'top');
  const left = spec.lh ? firstNote(spec.lh, 'low') : null;
  return `Măsura ${(spec.time ?? [4, 4]).join('/')}, ${spec.tempo} de pătrimi pe minut. La cheie: ${keyText(spec.fifths)}.` +
    (firstBarNumber(spec.rh, spec.time) === 0 ? ' Începe cu anacruză.' : '') +
    (right ? ` Dreapta începe cu ${right.name}${left ? `, stânga cu ${left.name}` : ''}.` : '');
}

export function quizSets(pieces: readonly Piece[]): QuizSet[] {
  return [
    { nume: THEORY, intrebari: theory, reguli: theoryRules },
    ...pieces.map((p) => ({ nume: p.title, intrebari: () => pieceQuestions(p), reguli: () => [{ titlu: p.title, text: pieceSummary(p) }] })),
  ];
}
