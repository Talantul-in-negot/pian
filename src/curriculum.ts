/**
 * The learning path: levels of pieces, written in a compact text notation and turned into MusicXML,
 * so they go through exactly the same parser, score view and practice modes as an uploaded file.
 *
 * Notation, one string per hand, measures separated by "|", notes by spaces:
 *   E4q   note: letter, optional # or b, octave (C4 = middle C), length w h q e (whole, half, quarter, eighth)
 *   G4h.  a dot after the length adds half (dotted half = 3 beats, dotted quarter = 1.5 beats)
 *   rq    a rest, same lengths
 *   C3h+G3h  notes joined with + sound together (same length)
 * Every measure must add up to the time signature, or building the piece throws. Only the first measure may be
 * shorter (an anacrusis, or pickup): write just the notes before the first bar line, in both hands (e.g. "C4q | ...").
 * An eighth with a dot is not supported (it would need a finer grid).
 */

export interface PieceSpec {
  id: string;
  title: string;
  /** Quarter notes per minute. */
  tempo: number;
  /** Key signature: sharps (+) or flats (-). */
  fifths?: number;
  /** Time signature, default 4/4. */
  time?: [number, number];
  rh: string;
  lh?: string;
}

export interface Piece {
  id: string;
  title: string;
  level: number;
  tempo: number;
  xml: string;
  /** The piece as written in the notation, so it can be edited. */
  spec: PieceSpec;
}

export interface Level {
  id: number;
  title: string;
  goal: string;
  pieces: Piece[];
}

const DIVISIONS = 2; // per quarter note, so an eighth is 1
const BASE: Record<string, number> = { w: 8, h: 4, q: 2, e: 1 };
const TYPE: Record<string, string> = { w: 'whole', h: 'half', q: 'quarter', e: 'eighth' };
const NOTE_RE = /^([A-G])([#b]?)(\d)([whqe])(\.?)$/;
const REST_RE = /^r([whqe])(\.?)$/;

interface Parsed {
  pitches: { step: string; alter: number; octave: number }[]; // empty = rest
  length: number; // in divisions
  type: string;
  dot: boolean;
}

function parseToken(token: string): Parsed {
  const parts = token.split('+');
  let length = -1;
  let type = '';
  let dot = false;
  const pitches: Parsed['pitches'] = [];
  for (const part of parts) {
    const rest = REST_RE.exec(part);
    const note = NOTE_RE.exec(part);
    if (!rest && !note) throw new Error(`Notă necunoscută: „${token}”`);
    const [len, dotted] = rest ? [rest[1], rest[2]] : [note![4], note![5]];
    const value = BASE[len] * (dotted ? 1.5 : 1);
    if (!Number.isInteger(value)) throw new Error(`Durata nu este suportată: „${token}”`);
    if (length >= 0 && value !== length) throw new Error(`Notele unui acord trebuie să aibă aceeași durată: „${token}”`);
    if (rest && parts.length > 1) throw new Error(`O pauză nu poate fi într-un acord: „${token}”`);
    length = value;
    type = TYPE[len];
    dot = !!dotted;
    if (note) pitches.push({ step: note[1], alter: note[2] === '#' ? 1 : note[2] === 'b' ? -1 : 0, octave: Number(note[3]) });
  }
  return { pitches, length, type, dot };
}

function noteXml(p: Parsed, staff: number | null): string {
  const staffXml = staff ? `<voice>${staff}</voice>` : '<voice>1</voice>';
  const tail = `<duration>${p.length}</duration>${staffXml}<type>${p.type}</type>${p.dot ? '<dot/>' : ''}${staff ? `<staff>${staff}</staff>` : ''}`;
  if (p.pitches.length === 0) return `<note><rest/>${tail}</note>`;
  return p.pitches
    .map((n, i) => {
      const alter = n.alter ? `<alter>${n.alter}</alter>` : '';
      return `<note>${i > 0 ? '<chord/>' : ''}<pitch><step>${n.step}</step>${alter}<octave>${n.octave}</octave></pitch>${tail}</note>`;
    })
    .join('');
}

interface Bar {
  xml: string;
  divisions: number;
}

/** The first bar may be shorter than the others (an anacrusis, or pickup); every other bar must be full. */
function measuresOf(text: string, staff: number | null, barDivisions: number, who: string): Bar[] {
  return text.split('|').map((bar, i) => {
    const tokens = bar.trim().split(/\s+/).filter(Boolean);
    const parsed = tokens.map(parseToken);
    const sum = parsed.reduce((s, p) => s + p.length, 0);
    const fits = i === 0 ? sum > 0 && sum <= barDivisions : sum === barDivisions;
    if (!fits) {
      const need = i === 0 ? `cel mult ${barDivisions / DIVISIONS}` : `${barDivisions / DIVISIONS}`;
      throw new Error(`${who}, măsura ${i + 1}: are ${sum / DIVISIONS} timpi, trebuie ${need}`);
    }
    return { xml: parsed.map((p) => noteXml(p, staff)).join(''), divisions: sum };
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Turn a piece written in the notation above into a MusicXML document. Throws on a malformed piece. */
export function buildPieceXml(spec: PieceSpec): string {
  const [beats, unit] = spec.time ?? [4, 4];
  const barDivisions = ((beats * 4) / unit) * DIVISIONS;
  const rh = measuresOf(spec.rh, spec.lh ? 1 : null, barDivisions, `${spec.id} (dreapta)`);
  const lh = spec.lh ? measuresOf(spec.lh, 2, barDivisions, `${spec.id} (stânga)`) : null;
  if (lh && lh.length !== rh.length) throw new Error(`${spec.id}: mâna stângă are alt număr de măsuri decât dreapta`);

  const clefs = lh
    ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>'
    : '<clef><sign>G</sign><line>2</line></clef>';
  const first =
    `<attributes><divisions>${DIVISIONS}</divisions><key><fifths>${spec.fifths ?? 0}</fifths></key>` +
    `<time><beats>${beats}</beats><beat-type>${unit}</beat-type></time>${clefs}</attributes>` +
    `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit>` +
    `<per-minute>${spec.tempo}</per-minute></metronome></direction-type><sound tempo="${spec.tempo}"/></direction>`;

  if (lh && lh[0].divisions !== rh[0].divisions) throw new Error(`${spec.id}: prima măsură are alt număr de timpi la cele două mâini`);
  // a short first bar is an anacrusis: MusicXML numbers it 0, and the full bars start at 1
  const pickup = rh[0].divisions < barDivisions;

  const body = rh
    .map((bar, i) => {
      const left = lh ? `<backup><duration>${bar.divisions}</duration></backup>${lh[i].xml}` : '';
      const attrs = i === 0 && pickup ? ' number="0" implicit="yes"' : ` number="${pickup ? i : i + 1}"`;
      return `<measure${attrs}>${i === 0 ? first : ''}${bar.xml}${left}</measure>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1">' +
    `<work><work-title>${esc(spec.title)}</work-title></work>` +
    '<part-list><score-part id="P1"><part-name>Pian</part-name></score-part></part-list>' +
    `<part id="P1">${body}</part></score-partwise>`
  );
}

interface LevelSpec {
  title: string;
  goal: string;
  pieces: PieceSpec[];
}

// Traditional and public-domain tunes (Beethoven's "Ode to Joy" included), simplified, plus original exercises.
const SPECS: LevelSpec[] = [
  {
    title: 'Prima mână',
    goal: 'Mâna dreaptă, cinci degete (do–sol), note de câte un timp.',
    pieces: [
      {
        id: 'urcam-si-coboram',
        title: 'Urcăm și coborâm',
        tempo: 70,
        rh: 'C4q D4q E4q F4q | G4q F4q E4q D4q | C4h E4h | G4h E4h | C4w',
      },
      {
        id: 'mary',
        title: 'Mary avea un mieluț',
        tempo: 72,
        rh: 'E4q D4q C4q D4q | E4q E4q E4h | D4q D4q D4h | E4q G4q G4h | E4q D4q C4q D4q | E4q E4q E4q E4q | D4q D4q E4q D4q | C4w',
      },
      {
        id: 'jingle-bells',
        title: 'Jingle Bells (varianta ușoară)',
        tempo: 80,
        rh: 'E4q E4q E4h | E4q E4q E4h | E4q G4q C4q D4q | E4w | F4q F4q F4q F4q | F4q E4q E4q E4q | E4q D4q D4q E4q | D4h G4h',
      },
    ],
  },
  {
    title: 'Ambele mâini',
    goal: 'Melodia în mâna dreaptă, note lungi în mâna stângă.',
    pieces: [
      {
        id: 'au-clair',
        title: 'Au clair de la lune',
        tempo: 70,
        rh: 'C4q C4q C4q D4q | E4h D4h | C4q E4q D4q D4q | C4w',
        lh: 'C3w | C3h G2h | C3h G2h | C3w',
      },
      {
        id: 'twinkle',
        title: 'Twinkle, Twinkle, Little Star',
        tempo: 76,
        rh:
          'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h | G4q G4q F4q F4q | E4q E4q D4h | ' +
          'G4q G4q F4q F4q | E4q E4q D4h | C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h',
        lh: 'C3w | F3w | C3w | G2h C3h | C3w | G2w | C3w | G2w | C3w | F3w | C3w | G2h C3h',
      },
    ],
  },
  {
    title: 'Ritmuri noi',
    goal: 'Note scurte, pauze și ritmul cu punct.',
    pieces: [
      {
        id: 'note-scurte',
        title: 'Note scurte și pauze',
        tempo: 72,
        rh: 'C4e D4e E4q G4q rq | G4e A4e G4q E4q rq | F4e G4e A4q G4q F4q | E4h rh',
        lh: 'C3w | C3w | F3w | C3w',
      },
      {
        id: 'ode-bucuriei',
        title: 'Oda bucuriei (Beethoven)',
        tempo: 76,
        rh: 'E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | E4q. D4e D4h | E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | D4q. C4e C4h',
        lh: 'C3w | C3w | C3w | G2w | C3w | C3w | C3w | G2h C3h',
      },
    ],
  },
  {
    title: 'Trei timpi',
    goal: 'Măsura de 3/4, ca în vals.',
    pieces: [
      {
        id: 'pasi-in-trei',
        title: 'Pași în trei',
        tempo: 80,
        time: [3, 4],
        rh: 'C4q D4q E4q | F4q G4q A4q | G4h. | F4q E4q D4q | E4q D4q C4q | C4h.',
        lh: 'C3h. | F3h. | C3h. | G2h. | C3h. | C3h.',
      },
      {
        id: 'vals-mic',
        title: 'Vals mic',
        tempo: 84,
        time: [3, 4],
        rh: 'E4q G4q G4q | A4q A4q A4q | G4h. | F4q F4q E4q | D4q D4q D4q | C4h.',
        lh: 'C3h. | F3h. | C3h. | F3h. | G2h. | C3h.',
      },
      {
        // From a printed score (Scottish song, arr. E.P.). No key signature: the B flats are written out, as printed.
        // The repeats and the 1st/2nd endings are played out in full, since the notation has no repeat signs.
        // Ties are not supported, so a tied note is written as two notes (G4h. G4h and the bass F3h rq).
        id: 'my-bonnie',
        title: 'My Bonnie Lies over the Ocean',
        tempo: 84,
        time: [3, 4],
        rh:
          // anacrusis, then the first part with its 1st ending
          'C4q | A4q G4q F4q | G4q F4q D4q | C4h. | A3h C4q | A4q G4q F4q | F4q E4q F4q | G4h. | G4h C4q | ' +
          // the first part again, now with the 2nd ending
          'A4q G4q F4q | G4q F4q D4q | C4h. | A3h C4q | D4q G4q F4q | E4q D4q E4q | F4h. | F4h. | ' +
          // the second part, played twice (1st ending the first time, 2nd ending the second)
          'C4h. | F4h. | D4h. | G4h F4q | E4q E4q E4q | E4q D4q E4q | F4h G4q | A4h. | ' +
          'C4h. | F4h. | D4h. | G4h F4q | E4q E4q E4q | E4q D4q E4q | F4h. | F4h.',
        lh:
          'rq | F3h. | Bb3h. | F3h. | F3h rq | F3h. | G3h. | rq C4q B3q | C4h rq | ' +
          'F3h. | Bb3h. | F3h. | F3h rq | Bb3h. | C4h. | rq C4q A3q | F3h. | ' +
          'rq A3q A3q | rq A3q A3q | rq Bb3q Bb3q | rq Bb3q Bb3q | C4h. | Bb3h. | rq A3q Bb3q | C4h. | ' +
          'rq A3q A3q | rq A3q A3q | rq Bb3q Bb3q | rq Bb3q Bb3q | C4h. | Bb3h. | rq C4q A3q | F3h.',
      },
    ],
  },
  {
    title: 'Alte game',
    goal: 'Sol major: un diez (fa♯) pe portativ.',
    pieces: [
      {
        id: 'scara-sol',
        title: 'Scara lui sol',
        tempo: 72,
        fifths: 1,
        rh: 'G4q A4q B4q C5q | D5q E5q F#5q G5q | G5q F#5q E5q D5q | C5q B4q A4q G4q',
        lh: 'G2w | D3w | D3w | G2w',
      },
      {
        id: 'ode-sol',
        title: 'Oda bucuriei în sol major',
        tempo: 76,
        fifths: 1,
        rh: 'B4q B4q C5q D5q | D5q C5q B4q A4q | G4q G4q A4q B4q | B4q. A4e A4h | B4q B4q C5q D5q | D5q C5q B4q A4q | G4q G4q A4q B4q | A4q. G4e G4h',
        lh: 'G2w | G2w | G2w | D3w | G2w | G2w | G2w | D3h G2h',
      },
      {
        // Carol no. 272 of a hymnal (French melody), F major. The right hand is the soprano line, read from the print and
        // checked against a clean engraving (melodia.ro, in G major, one tone higher). The left hand is the bass voice for
        // the verse (bars 1-8) and the first three bars of each refrain (9-11, 15-17); the other bars are a simplified bass
        // (F and C roots), because the print is crowded with pencil marks there. The repeats are written out in full.
        id: 'ingeri-mii',
        title: 'Îngeri mii în ceruri cântă',
        tempo: 96,
        fifths: -1,
        rh:
          // verse, twice (the second time with the next lines of the text)
          'A4q A4q A4q A4e C5e | C5q. Bb4e A4q F4q | A4q A4e G4e A4q A4e C5e | C5q. Bb4e A4h | ' +
          'A4q A4q A4q A4e C5e | C5q. Bb4e A4q F4q | A4q A4e G4e A4q A4e C5e | C5q. Bb4e A4h | ' +
          // refrain "Glo-o-o-rie", then the refrain again with the ending
          'C5h D5e C5e Bb4e A4e | Bb4h C5e Bb4e A4e G4e | A4h Bb4e A4e G4e F4e | G4q. C4e C4h | F4q G4q A4q Bb4q | A4h G4h | ' +
          'C5h D5e C5e Bb4e A4e | Bb4h C5e Bb4e A4e G4e | A4h Bb4e A4e G4e F4e | G4q. C4e C4h | F4q G4q A4q Bb4q | A4h G4h | F4w',
        lh:
          'F3q F3q F3q F3q | E3q. E3e F3q F3q | F3q F3q F3q F3q | C3q D3e E3e F3h | ' +
          'F3q F3q F3q F3q | E3q. E3e F3q F3q | F3q F3q F3q F3q | C3q D3e E3e F3h | ' +
          'F3q Eb3q D3h | G3q F3q E3h | F3q E3q D3q Bb2e B2e | C3h C3h | F3w | F3h C3h | ' +
          'F3q Eb3q D3h | G3q F3q E3h | F3q E3q D3q Bb2e B2e | C3h C3h | F3w | F3h C3h | F2w',
      },
    ],
  },
];

export const LEVELS: Level[] = SPECS.map((level, i) => ({
  id: i + 1,
  title: level.title,
  goal: level.goal,
  pieces: level.pieces.map((spec) => ({
    id: spec.id,
    title: spec.title,
    level: i + 1,
    tempo: spec.tempo,
    xml: buildPieceXml(spec),
    spec,
  })),
}));

/** Every piece in the order of the path. */
export const PATH: Piece[] = LEVELS.flatMap((l) => l.pieces);

export const pieceById = (id: string): Piece | undefined => PATH.find((p) => p.id === id);
