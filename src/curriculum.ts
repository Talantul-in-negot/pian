/**
 * The learning path: levels of pieces, written in a compact text notation and turned into MusicXML,
 * so they go through exactly the same parser, score view and practice modes as an uploaded file.
 *
 * Notation, one string per hand, measures separated by "|", notes by spaces:
 *   E4q   note: letter, optional # or b, octave (C4 = middle C), length w h q e s (whole, half, quarter, eighth, sixteenth)
 *   G4h.  a dot after the length adds half (dotted half = 3 beats, dotted quarter = 1.5, dotted eighth = 0.75)
 *   rq    a rest, same lengths
 *   C3h+G3h  notes joined with + sound together (same length)
 *   E4q'  a vertical line over the note (only a sign: it sounds the same)
 * Every measure must add up to the time signature, or building the piece throws. Only the first measure may be
 * shorter (an anacrusis, or pickup): write just the notes before the first bar line, in both hands (e.g. "C4q | ...").
 * A sixteenth with a dot is not supported (it would need a finer grid).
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
  /** Indexes of the bars (0 = the first one, a pickup included) that begin a new row, as on the printed sheet. */
  rows?: number[];
  /** A circle around the key signature, as a reminder. */
  circledKey?: boolean;
  /** Words printed over a bar, by its number on the sheet. */
  words?: Record<number, string>;
  /** The long phrase arcs of the sheet, which no single note can carry (it may already have a tie). */
  phrases?: Phrase[];
  /** Text under the notes, up to four rows, by hand and the beat the note starts on: "rh:12". */
  lyrics?: Record<string, string[]>;
}

/** An arc from one note to another; a place is "bar:beat:note", as in "9:0:C5". */
export interface Phrase {
  hand: 'rh' | 'lh';
  from: string;
  to: string;
  above?: boolean;
  /** Eighths under the arc that keep their own flag instead of being beamed. */
  flags?: string[];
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

/** How a length in divisions is written as a single note. */
const WRITTEN: Record<number, { type: string; dot: boolean }> = {
  4: { type: 'quarter', dot: false },
  6: { type: 'quarter', dot: true },
  8: { type: 'half', dot: false },
  12: { type: 'half', dot: true },
  16: { type: 'whole', dot: false },
};
const DIVISIONS = 4; // per quarter note, so a sixteenth is 1
const BASE: Record<string, number> = { w: 16, h: 8, q: 4, e: 2, s: 1 };
const TYPE: Record<string, string> = { w: 'whole', h: 'half', q: 'quarter', e: 'eighth', s: '16th' };
/** A note, optionally with the finger (1-5) to play it with after "^" (two digits stand one above the other; "o" circles them), "!" to circle the note, and last "~s" or "~j" for an arc above or below, to the next note, or further with a number: C4q^1, C4q^3o, C4q!, C4q~s, C4q~s3 (to the third note on). */
const NOTE_RE = /^([A-G])([#b]?)(\d)([whqes])(\.?)(?:\^([1-5]{1,2})(o?))?(!?)('?)(=?)(?:~([sj])(\d*))?$/;
/** The finger numbers inside a circle. */
const CIRCLED = ['①', '②', '③', '④', '⑤'];
const REST_RE = /^r([whqes])(\.?)$/;

interface Pitch {
  step: string;
  alter: number;
  octave: number;
  finger?: string;
  circled?: boolean;
  /** A vertical line over the note, as a reminder. */
  lined?: boolean;
  /** A natural sign to print although the note needs none. */
  natural?: boolean;
  /** An arc starting here: s = above, j = below. */
  arc?: string;
  /** How many notes further the arc ends (1: the next one). */
  span?: number;
  /** Set by linkArcs: a short arc to the same pitch ties the two notes, which are then struck once. */
  tieStop?: boolean;
  tieStart?: boolean;
  /** The arc drawn for this tie; it goes away when the two notes are written as one. */
  tieArc?: Arc;
}

interface Parsed {
  /** The text under this note, row by row. */
  words?: string[];
  pitches: Pitch[]; // empty = rest
  length: number; // in divisions
  type: string;
  dot: boolean;
}

/** Length of one token of the notation (a note, a chord or a rest), in beats. */
export function tokenBeats(token: string): number {
  return parseToken(token).length / DIVISIONS;
}

/** Beats in one bar of a time signature (default 4/4). */
export function beatsPerBarOf(time?: [number, number]): number {
  const [beats, unit] = time ?? [4, 4];
  return (beats * 4) / unit;
}

/** The number the score prints on a hand's first bar: 0 when it is a short pickup bar, else 1. */
export function firstBarNumber(hand: string, time?: [number, number]): 0 | 1 {
  try {
    const beats = hand.split('|')[0].trim().split(/\s+/).filter(Boolean).reduce((s, t) => s + tokenBeats(t), 0);
    return beats > 0 && beats < beatsPerBarOf(time) - 1e-9 ? 0 : 1;
  } catch {
    return 1;
  }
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
    if (note) pitches.push({ step: note[1], alter: note[2] === '#' ? 1 : note[2] === 'b' ? -1 : 0, octave: Number(note[3]), finger: note[6] && (note[7] ? [...note[6]].map((d) => CIRCLED[Number(d) - 1]).join('') : note[6]), circled: !!note[8], lined: !!note[9], natural: !!note[10], arc: note[11], span: Number(note[12]) || 1 });
  }
  return { pitches, length, type, dot };
}

function noteXml(p: Parsed, staff: number | null, voice: number, stem?: 'up' | 'down'): string {
  const tail = `<duration>${p.length}</duration><voice>${voice}</voice><type>${p.type}</type>${p.dot ? '<dot/>' : ''}${stem ? `<stem>${stem}</stem>` : ''}${staff ? `<staff>${staff}</staff>` : ''}`;
  if (p.pitches.length === 0) return `<note><rest/>${tail}</note>`;
  const lyrics = (p.words ?? []).map((word, row) => (word ? `<lyric number="${row + 1}"><syllabic>single</syllabic><text>${esc(word)}</text></lyric>` : '')).join('');
  return p.pitches
    .map((n, i) => {
      const alter = n.alter ? `<alter>${n.alter}</alter>` : '';
      const marks = [...(n.finger ?? '')].map((f) => `<fingering>${f}</fingering>`).join('') + (n.circled ? '<other-technical>circle</other-technical>' : '') + (n.lined ? '<other-technical>line</other-technical>' : '') + (n.natural ? '<other-technical>natural</other-technical>' : '');
      const tie = (n.tieStop ? '<tie type="stop"/>' : '') + (n.tieStart ? '<tie type="start"/>' : '');
      // the arcs themselves are drawn by the app (circles.ts): the renderer puts them badly where there are two voices
      const notations = marks ? `<notations><technical>${marks}</technical></notations>` : '';
      // <tie> comes right after <duration>
      const body = tie ? tail.replace('</duration>', `</duration>${tie}`) : tail;
      return `<note>${i > 0 ? '<chord/>' : ''}<pitch><step>${n.step}</step>${alter}<octave>${n.octave}</octave></pitch>${body}${notations}${i === 0 ? lyrics : ''}</note>`;
    })
    .join('');
}

const height = (p: Parsed['pitches'][number]) => p.octave * 12 + 'C D EF G A B'.indexOf(p.step) + p.alter;

/** An arc to be drawn: where it starts and ends (beat of the piece, staff, MIDI note) and on which side. */
export interface Arc {
  from: number;
  to: number;
  staff: number;
  fromMidi: number;
  toMidi: number;
  above: boolean;
  /** Eighths that keep their own flag because of this arc, as [beat, MIDI note]. */
  flags?: [number, number][];
}

/**
 * Finds the note every arc ends on. A short arc reaches the next chord of the same hand and is left out before a
 * rest; a long one counts that many notes on, over rests too, and stops at the last note there is.
 */
function linkArcs(tokens: Parsed[], staff: number | null, arcs: Arc[]): void {
  const lowestFirst = (p: Parsed) => [...p.pitches].sort((a, b) => height(a) - height(b));
  const beats: number[] = [];
  tokens.reduce((at, t, i) => {
    beats[i] = at / DIVISIONS;
    return at + t.length;
  }, 0);
  tokens.forEach((token, i) => {
    for (const n of token.pitches) {
      if (!n.arc) continue;
      const span = n.span ?? 1;
      let end = i + 1;
      if (span > 1) {
        const later = tokens.map((_, k) => k).filter((k) => k > i && tokens[k].pitches.length > 0);
        end = later[Math.min(span, later.length) - 1] ?? tokens.length;
      }
      const next = tokens[end];
      if (!next?.pitches.length) continue;
      // in a chord the bass goes on to the bass and any other note to the top; a lone note prefers its own pitch
      const to = lowestFirst(next);
      const bass = token.pitches.length > 1 && lowestFirst(token)[0] === n;
      const own = token.pitches.length === 1 ? to.find((m) => height(m) === height(n)) : undefined;
      const target = own ?? (bass ? to[0] : to[to.length - 1]);
      const same = height(target) === height(n);
      if (same && end === i + 1) {
        n.tieStart = true;
        target.tieStop = true;
      }
      const arc: Arc = { from: beats[i], to: beats[end], staff: staff ?? 1, fromMidi: midiOf(n), toMidi: midiOf(target), above: n.arc === 's' };
      arcs.push(arc);
      // as on a vocal score: an arc from a longer note that ends on an eighth is one syllable, the next eighth
      // is another, so the two are not beamed
      const after = tokens[end + 1];
      if (!same && token.length > 2 && next.length === 2 && after?.length === 2 && after.pitches.length) {
        const other = lowestFirst(after);
        arc.flags = [
          [beats[end], midiOf(target)],
          [beats[end + 1], midiOf(other[target === to[0] ? 0 : other.length - 1])],
        ];
      }
      if (same && end === i + 1) n.tieArc = arc;
    }
  });
}

/** The MIDI number of a written pitch (C4 = 60). */
const midiOf = (p: Pitch) => 12 * (p.octave + 1) + 'C D EF G A B'.indexOf(p.step) + p.alter;

/**
 * Tied notes that follow one another in one voice are printed as one longer note, as on the sheet: a dotted quarter
 * over two eighths of the other voice, a half over four. A note that goes into the longer one comes back as null.
 */
function joinTied(voice: Parsed[], arcs: Arc[]): (Parsed | null)[] {
  const out: (Parsed | null)[] = [...voice];
  for (let i = 0; i < voice.length; i++) {
    if (voice[i].pitches.length !== 1) continue;
    const first = voice[i].pitches[0];
    let last = first;
    let length = voice[i].length;
    let best: { end: number; last: Pitch; length: number } | null = null;
    for (let end = i + 1; end < voice.length && last.tieStart; end++) {
      const [next, ...others] = voice[end].pitches;
      if (!next || others.length || height(next) !== height(last) || next.finger || next.circled || next.lined) break;
      last = next;
      length += voice[end].length;
      if (WRITTEN[length]) best = { end, last, length };
    }
    if (!best) continue;
    // the ties inside the longer note are not drawn; one going on from its end now starts where it does
    for (let k = i; k < best.end; k++) {
      const arc = voice[k].pitches[0].tieArc;
      if (arc) arcs.splice(arcs.indexOf(arc), 1);
    }
    if (best.last.tieArc && first.tieArc) best.last.tieArc.from = first.tieArc.from;
    out[i] = { ...voice[i], ...WRITTEN[best.length], length: best.length, pitches: [{ ...first, tieStart: best.last.tieStart }] };
    out.fill(null, i + 1, best.end + 1);
    i = best.end;
  }
  return out;
}

/**
 * The notes of one bar of a hand. A bar with notes struck together is written as two voices, as on a hymn sheet:
 * the lowest note of each chord with the stem down, everything else with the stem up.
 */
function barXml(parsed: Parsed[], staff: number | null, arcs: Arc[]): string {
  const voice = staff === 2 ? 5 : 1;
  if (!parsed.some((p) => p.pitches.length > 1)) return parsed.map((p) => noteXml(p, staff, voice)).join('');
  const sorted = parsed.map((p) => [...p.pitches].sort((a, b) => height(a) - height(b)));
  const upper = parsed.map((p, i) => ({ ...p, pitches: sorted[i].length > 1 ? sorted[i].slice(1) : sorted[i] }));
  // a single note or a rest belongs to the upper voice; the lower one only lets the time pass
  const lower = parsed.map((p, i) => ({ ...p, pitches: sorted[i].length > 1 ? [sorted[i][0]] : [] }));
  const forward = (p: Parsed) => `<forward><duration>${p.length}</duration><voice>${voice + 1}</voice>${staff ? `<staff>${staff}</staff>` : ''}</forward>`;
  const upOut = joinTied(upper, arcs);
  const up = upOut.map((p) => (p ? noteXml(p, staff, voice, p.pitches.length ? 'up' : undefined) : ''));
  // the text goes under the upper note; under the lower one only where the upper is still held
  const under = lower.map((p, i) => (upOut[i] ? { ...p, words: undefined } : p));
  const down = joinTied(under, arcs).map((p) => (!p ? '' : p.pitches.length ? noteXml(p, staff, voice + 1, 'down') : forward(p)));
  const total = parsed.reduce((sum, p) => sum + p.length, 0);
  return `${up.join('')}<backup><duration>${total}</duration></backup>${down.join('')}`;
}

interface Bar {
  xml: string;
  divisions: number;
}

/** The first bar may be shorter than the others (an anacrusis, or pickup); every other bar must be full. */
function measuresOf(text: string, staff: number | null, barDivisions: number, who: string, arcs: Arc[], words: (beat: number) => string[] | undefined): Bar[] {
  let first = 1; // the printed number of the first bar: 0 for a pickup
  const all = text.split('|').map((bar) => bar.trim().split(/\s+/).filter(Boolean).map(parseToken));
  linkArcs(all.flat(), staff, arcs); // across bar lines too
  let at = 0;
  for (const token of all.flat()) {
    token.words = words(at / DIVISIONS);
    at += token.length;
  }
  return all.map((parsed, i) => {
    const sum = parsed.reduce((s, p) => s + p.length, 0);
    const fits = i === 0 ? sum > 0 && sum <= barDivisions : sum === barDivisions;
    if (i === 0 && sum < barDivisions) first = 0;
    if (!fits) {
      const need = i === 0 ? `cel mult ${barDivisions / DIVISIONS}` : `${barDivisions / DIVISIONS}`;
      throw new Error(`${who}, măsura ${i + first}: are ${sum / DIVISIONS} timpi, trebuie ${need}`);
    }
    return { xml: barXml(parsed, staff, arcs), divisions: sum };
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Turn a piece written in the notation above into a MusicXML document. Throws on a malformed piece. */
export function buildPieceXml(spec: PieceSpec): string {
  const [beats, unit] = spec.time ?? [4, 4];
  const barDivisions = ((beats * 4) / unit) * DIVISIONS;
  const arcs: Arc[] = [];
  const rh = measuresOf(spec.rh, spec.lh ? 1 : null, barDivisions, `${spec.id} (dreapta)`, arcs, (beat) => spec.lyrics?.[`rh:${beat}`]);
  const lh = spec.lh ? measuresOf(spec.lh, 2, barDivisions, `${spec.id} (stânga)`, arcs, (beat) => spec.lyrics?.[`lh:${beat}`]) : null;
  if (lh && lh.length !== rh.length) throw new Error(`${spec.id}: mâna stângă are alt număr de măsuri decât dreapta`);
  const firstNumber = rh[0].divisions < barDivisions ? 0 : 1;
  const place = (text: string): [number, number] => {
    const [bar, beat, name] = text.split(':');
    const before = rh.slice(0, Number(bar) - firstNumber).reduce((sum, b) => sum + b.divisions, 0);
    const [, step, accidental, octave] = /^([A-G])([#b]?)(\d)$/.exec(name)!;
    return [before / DIVISIONS + Number(beat), midiOf({ step, alter: accidental === '#' ? 1 : accidental === 'b' ? -1 : 0, octave: Number(octave) } as Pitch)];
  };
  for (const phrase of spec.phrases ?? []) {
    const [from, fromMidi] = place(phrase.from);
    const [to, toMidi] = place(phrase.to);
    arcs.push({ from, to, fromMidi, toMidi, staff: phrase.hand === 'lh' ? 2 : 1, above: !!phrase.above, flags: phrase.flags?.map(place) });
  }

  const clefs = lh
    ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>'
    : '<clef><sign>G</sign><line>2</line></clef>';
  const first =
    `<attributes><divisions>${DIVISIONS}</divisions><key><fifths>${spec.fifths ?? 0}</fifths></key>${spec.circledKey ? '<!--circled-key-->' : ''}${arcs.length ? `<!--arcs:${JSON.stringify(arcs)}-->` : ''}` +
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
      const row = spec.rows?.includes(i) ? '<print new-system="yes"/>' : '';
      const text = spec.words?.[i + firstNumber];
      const word = text ? `<direction placement="above"><direction-type><words>${esc(text)}</words></direction-type>${lh ? '<staff>1</staff>' : ''}</direction>` : '';
      return `<measure${attrs}>${row}${i === 0 ? first : ''}${word}${bar.xml}${left}</measure>`;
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

// The pieces the learner added, from printed scores, written out in full (the notation has no repeat signs).
const SPECS: LevelSpec[] = [
  {
    title: 'Piesele mele',
    goal: 'Piese adăugate după partituri tipărite. Poți modifica oricare cu „Modifică piesa”.',
    pieces: [
      {
        // Carol no. 272 of a hymnal (French melody), F major, written for four voices. Each hand plays two of them: the right
        // hand soprano + alto, the left hand tenor + bass, as two notes on one stem (C3q+C4q). The verse (bars 1-8) is read
        // in full that way. The refrain is polyphonic (the voices move on their own, with slurs and pencil marks), and the
        // notation has one voice per hand, so there the right hand plays the soprano line and the left hand the bass voice
        // (a simplified bass in bars 12-14 and 18-20); only the last chord is in full. In bars 4 and 8 the tenor holds a
        // C while the bass moves; it is written as C4 played again with each bass note. The repeats are written out.
        id: 'ingeri-mii',
        rows: [4, 8, 12, 16], // where a new row starts, as on the printed sheet
        title: 'Îngeri mii în ceruri cântă',
        words: { 9: 'Refren' },
        lyrics: {
          // the four verses
          'rh:0': ['1. În-', '2. Ce-i', '3. Prun-', '4. Vi-'], 'rh:1': ['geri', 'cu', 'cul', 'no'], 'rh:2': ['mii', 'bu-', 'sfânt', 'azi'], 'rh:3': ['în', 'cu-', 'cu', 'la'],
          'rh:4': ['ce-', 'ri-', 'chip', 'ies-'], 'rh:5.5': ['ruri', 'a', 'de', 'lea'], 'rh:6': ['cân-', 'voas-', 'soa-', 'sfân-'], 'rh:7': ['tă,', 'tră?', 're,', 'tă,'],
          'rh:8': ['Pe', 'Voi,', 'E', 'Lau-'], 'rh:9': ['dea-', 'păs-', 'nes-', 'dă'], 'rh:10': ['su-', 'tori,', 'pus', 'să-i'], 'rh:11': ['pra', 'ce', 'de', 'a-'],
          'rh:12': ['vă-', 'a-', 'lu-', 'duci'], 'rh:13.5': ['i-', 'u-', 'mi-', 'sme-'], 'rh:14': ['lor.', 'ziți?', 'nos.', 'rit.'], 'rh:16': ['Mun-', 'Ce', 'Sfinți', 'Via-'],
          'rh:17': ['ții', 'a-', 'pă-', 'ța'], 'rh:18': ['bu-', 'nun-', 'rinți', 'ta'], 'rh:19': ['cu-', 'ță', 'cu', 'doar'], 'rh:20': ['roși', 'co-', 'a-', 'Lui'],
          'rh:21.5': ['re-', 'ru-n', 'do-', 'pre-'], 'rh:22': ['pe-', 'sla-', 'ra-', 'da-'], 'rh:23': ['tă', 'vă?', 're', 'tă,'], 'rh:24': ['Ar-', 'Ce-as-', 'Îl', 'Pen-'],
          'rh:25': ['mo-', 'cul-', 've-', 'tru'], 'rh:26': ['ni-', 'tați', 'ghea-', 'El'], 'rh:27': ['a,', 'a-', 'ză', 'e-un'], 'rh:28': ['cân-', 'șa', 'pe', 'dar'],
          'rh:29.5': ['tul', 'ui-', 'Hris-', 'do-'], 'rh:30': ['lor.', 'miți?', 'tos.', 'rit.'],
          // the refrain
          'rh:32': ['"Glo'], 'rh:45.5': ['ri -'], 'rh:46': ['e,'],
          'rh:48': ['S-a'], 'rh:49': ['năs -'], 'rh:50': ['cut'], 'rh:51': ['Me -'], 'rh:52': ['si -'], 'rh:54': ['a!"'],
          'rh:56': ['"Glo'], 'rh:69.5': ['ri -'], 'rh:70': ['e,'],
          'rh:72': ['S-a'], 'rh:73': ['năs -'], 'rh:74': ['cut'], 'rh:75': ['Me -'], 'rh:76': ['si'], 'rh:78': ['-'], 'rh:80': ['a!"'],
        },
        phrases: [
          { hand: 'rh', from: '9:0:C5', to: '12:0:G4', above: true },
          { hand: 'rh', from: '9:0:A4', to: '12:0:C4' },
          { hand: 'lh', from: '9:0:C4', to: '12:1:F3', above: true },
          { hand: 'lh', from: '9:0:F3', to: '12:1:D3', flags: ['12:1:D3', '12:1.5:D3', '12:1:F3', '12:1.5:F3'] },
          { hand: 'rh', from: '15:0:C5', to: '18:0:G4', above: true },
          { hand: 'rh', from: '15:0:A4', to: '18:0:C4' },
          { hand: 'lh', from: '15:0:C4', to: '18:1:F3', above: true },
          { hand: 'lh', from: '15:0:F3', to: '18:1:D3', flags: ['18:1:D3', '18:1.5:D3', '18:1:F3', '18:1.5:F3'] },
          // the two held chords before the end
          { hand: 'rh', from: '20:0:A4', to: '20:2:G4', above: true },
          { hand: 'rh', from: '20:0:F4', to: '20:2:E4' },
          { hand: 'lh', from: '20:0:C4', to: '20:2:Bb3', above: true },
          { hand: 'lh', from: '20:0:A2', to: '20:2:C3' },
        ],
        tempo: 96,
        fifths: -1,
        // as on the sheet, with the fingerings, circles, arcs and lines put on it while learning
        rh:
          'F4q+A4q F4q+A4q F4q+A4q F4e~j+A4e~s A4e+C5e | A4q.+C5q. G4e+Bb4e F4q+A4q C4q+F4q | F4q!+A4q! F4e!~j+A4e!~s E4e!+G4e! F4q!+A4q! F4e!~j+A4e!~s A4e!+C5e! | A4q.+C5q. G4e+Bb4e F4h+A4h | ' +
          'F4q+A4q F4q+A4q F4q+A4q F4e~j+A4e~s A4e+C5e | A4q.+C5q. G4e+Bb4e F4q+A4q C4q+F4q | F4q!+A4q! F4e!~j+A4e!~s E4e!+G4e! F4q!+A4q! F4e!~j+A4e!~s A4e!+C5e! | A4q.+C5q. G4e+Bb4e F4h+A4h | ' +
          'A4q^2+C5q^4~s G4q+C5q F#4e~j+D5e F#4e~j+C5e F#4e~j+Bb4e F#4e+A4e | G4h~j+Bb4h G4e~j+C5e G4e~j+Bb4e G4e~j+A4e G4e+G4e | F4h~j+A4h F4e~j+Bb4e F4e+A4e D4e~j+G4e D4e+F4e | C4q.+G4q. C4e+C4e C4h+C4h | ' +
          'D4q+F4q^42 E4q+G4q F4q+A4q^42 F4q+Bb4q | F4h+A4h E4h+G4h | A4q+C5q~s G4q+C5q F#4e~j+D5e F#4e~j+C5e F#4e~j+Bb4e F#4e+A4e | G4h~j+Bb4h G4e~j+C5e G4e~j+Bb4e G4e~j+A4e G4e+G4e | ' +
          'F4h~j+A4h F4e~j+Bb4e F4e+A4e D4e~j+G4e D4e+F4e | C4q.+G4q. C4e+C4e C4h+C4h | D4q+F4q E4q+G4q F4q+A4q F4q+Bb4q | F4h+A4h E4h+G4h | C4w+F4w',
        lh:
          'F3q+C4q F3q+C4q F3q+C4q F3q+C4q | E3q.+C4q. E3e+C4e F3q+C4q F3q+A3q | F3q!+C4q! F3q!+C4q! F3q!+C4q! F3q!+C4q! | C3q~j+C4q~s D3e+C4e E3e+C4e F3h+C4h | ' +
          'F3q+C4q F3q+C4q F3q+C4q F3q+C4q | E3q.+C4q. E3e+C4e F3q+C4q F3q+A3q | F3q!+C4q! F3q!+C4q! F3q!+C4q! F3q!+C4q! | C3q~j+C4q~s D3e+C4e E3e+C4e F3h+C4h | ' +
          "F3q+C4q'~s Eb3q'+C4q D3h+D4h~s | G3q+D4q~s F3q+D4q E3h=+C4h~s | F3q+C4q~s E3q+C4q D3q+Bb3q Bb2e+G3e~s B2e+G3e | C3q!+E3q! D3e!+F3e! D3e!+F3e! E3q~j+G3q~s C3q+E3q | " +
          'D3q+A3q C3q+C4q F3q+C4q Bb2q+D4q | C3h+C4h C3h+C4h | F3q+C4q~s Eb3q+C4q D3h+D4h~s | G3q+D4q~s F3q+D4q E3h=+C4h~s | ' +
          'F3q+C4q~s E3q+C4q D3q+Bb3q Bb2e+G3e~s B2e+G3e | C3q!+E3q! D3e!+F3e! D3e!+F3e! E3q~j+G3q~s C3q+E3q | D3q+A3q C3q+C4q F2q+C4q G2q+Bb3q | A2q+C4q~s Bb2q+C4q C3h+Bb3h | F2w+A3w',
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
      {
        // "We Wish You a Merry Christmas" from a printed score (G major, 3/4, with an anacrusis). The print has no repeat
        // signs, it writes the three phrases out; the bar 8 / bar 16 split by a double bar (a half note, then the one-beat
        // pickup of the next phrase) is written as one full measure. The left hand is read from the print; the bass bars
        // 13-15 (G F# E, F# half, G with four eighths) are the least sure.
        id: 'we-wish',
        rows: [6, 13, 20], // where a new row starts, as on the printed sheet
        title: 'We Wish You a Merry Christmas',
        tempo: 96,
        fifths: 1,
        time: [3, 4],
        rh:
          // pickup, then the first phrase "We wish you a Merry Christmas"
          'D4q | G4q G4e A4e G4e F#4e | E4q E4q E4q | A4q A4e B4e A4e G4e | F#4q D4q D4q | B4q B4e C5e B4e A4e | G4q E4q D4e D4e | E4q A4q F#4q | G4h D4q | ' +
          // "Good tidings we bring to you and your kin..."
          'G4q G4q G4q | F#4h F#4q | G4q F#4q E4q | D4h A4q | B4q A4q G4q | D5q D4q D4e D4e | E4q A4q F#4q | G4h D4q | ' +
          // the first phrase again, to the end
          'G4q G4e A4e G4e F#4e | E4q E4q E4q | A4q A4e B4e A4e G4e | F#4q D4q D4q | B4q B4e C5e B4e A4e | G4q E4q D4e D4e | E4q A4q F#4q | G4h rq',
        lh:
          'rq | B2h. | C3h. | C#3h. | D3h rq | D#3h. | E3h rq | C3h D3e C3e | B2e A2e G2q rq | ' +
          'B2h. | D3h. | E3q D3q C#3q | D3h rq | G3q F#3q E3q | F#3h rq | G3q F#3e E3e D3e C3e | B2h rq | ' +
          'B2h. | C3h. | C#3h. | D3h rq | D#3h. | E3h rq | C3h D3e C3e | B2e A2e G2q rq',
      },
      {
        // "God Rest You Merry, Gentlemen" from a printed score (D minor, 4/4, one flat). It starts with an eighth-note pickup
        // and has a repeat with a 1st and a 2nd ending: written out in full (the pickup of the repeat is the last eighth of
        // the 1st ending). The B flats are written out, as in the other pieces. Bass bars 2-4 and 6-8 are the least sure.
        id: 'god-rest',
        rows: [5, 9, 11, 15, 19], // where a new row starts, as on the printed sheet
        title: 'God Rest You Merry, Gentlemen',
        tempo: 100,
        fifths: -1,
        rh:
          // pickup, then bars 1-9 and the 1st ending
          'D4e | D4e A4e A4e G4e F4e E4e D4e C4e | D4e E4e F4e G4e A4q. D4e | D4e A4e A4e G4e F4e E4e D4e C4e | D4e E4e F4e G4e A4q. A4e | ' +
          'Bb4e G4e A4e Bb4e C5e D5e A4e G4e | F4e D4e E4e F4e G4q F4e G4e | A4q Bb4e A4e G4q A4e G4e | F4e D4e E4e F4e G4q F4e G4e | ' +
          'A4e Bb4e C5e D5e A4e G4e A4e G4e | F4q E4q D4q. D4e | ' +
          // the repeat, now with the 2nd ending
          'D4e A4e A4e G4e F4e E4e D4e C4e | D4e E4e F4e G4e A4q. D4e | D4e A4e A4e G4e F4e E4e D4e C4e | D4e E4e F4e G4e A4q. A4e | ' +
          'Bb4e G4e A4e Bb4e C5e D5e A4e G4e | F4e D4e E4e F4e G4q F4e G4e | A4q Bb4e A4e G4q A4e G4e | F4e D4e E4e F4e G4q F4e G4e | ' +
          'A4e Bb4e C5e D5e A4e G4e A4e G4e | F4q E4q D4h',
        lh:
          're | D3q A3q D3q A3q | D3q A3q D3q A3q | D3q A3q D3q A3q | D3q A3q D3q A3q | ' +
          'G3q F3q E3q D3q | A3q G3q E3q D3q | F3q F3q E3q E3q | A3q G3q E3q D3q | ' +
          'F3q E3q D3q A3q | D3q A3q D3q. A3e | ' +
          'D3q A3q D3q A3q | D3q A3q D3q A3q | D3q A3q D3q A3q | D3q A3q D3q A3q | ' +
          'G3q F3q E3q D3q | A3q G3q E3q D3q | F3q F3q E3q E3q | A3q G3q E3q D3q | ' +
          'F3q E3q D3q A3q | D3q A3q D3h',
      },
      {
        // "The First Noel" from a printed score (C major, 3/4), with a two-eighth pickup. The last bar is a half note,
        // which together with the pickup makes one bar; it is padded with a quarter rest. The bass bars 2-7 are the least sure.
        id: 'first-noel',
        rows: [6, 11], // where a new row starts, as on the printed sheet
        title: 'The First Noel',
        tempo: 96,
        time: [3, 4],
        // fingering and hand-drawn circles as on the sheet
        rh:
          'E4e^3 D4e | C4q. D4e E4e F4e | G4h^1o A4e B4e | C5q B4q A4q | G4h A4e B4e | C5q B4q A4q | G4q A4q B4q | C5q G4q^1 F4q^4 | E4h^3 E4e D4e | ' +
          'C4q. D4e E4e F4e | G4h^1 A4e B4e | C5q B4q A4q | G4h. | C5q B4q A4q | G4q A4q B4q | C5q G4q F4q^4 | E4h^3 rq',
        lh:
          'rq | C3q E3q G3q | C3q G3q F3q | E3q D3q F3q | E3q G3q F3q | E3q D3q F3q | E3q F3q G3q | E3q E3q D3q | C3h rq | ' +
          'A2q^5o! E3q^1 C3q^3 | B2q^5 E3q^2 G3q^1 | A2q^5o! C3q E3q | B2q^5 E3q^2 G3q^1 | A2q! C3q E3q | B2q^5 D3q^3 G3q^1 | C3q^5 E3q G3q | C3h rq',
      },
      {
        // "Cântați toți de bucurie" ("Joy to the World", Handel; tune Antioch), D major, 2/4, 19 bars from a printed score.
        // Right hand: soprano + alto, left hand: tenor + bass, as two notes on one stem. Bars 1-8 (the verse) were read in
        // full. In bar 3 the tenor holds a dotted quarter while the bass moves in quarters (here both play quarters), and in
        // bars 4 and 6 two voices share one note. Bars 9-19 ("And heaven and nature sing", sixteenth-note imitation): the
        // soprano and alto of bars 9-11 and 18-19 are read; bars 12-17 follow the printed shape (the same figure a step lower)
        // but are the least sure, and the left hand of bars 9-15 and 17 is a simple root + fifth under the harmony.
        id: 'cantati-toti',
        rows: [8, 13], // where a new row starts, as on the printed sheet
        title: 'Cântați toți de bucurie',
        tempo: 84,
        fifths: 2,
        time: [2, 4],
        rh:
          'D5q+F#4q C#5e.+A4e. B4s+G4s | A4q.+F#4q. G4e+E4e | F#4q+D4q E4q+C#4q | D4q. A4e | ' +
          'B4q.+G4q. B4e+G4e | C#5q.+E4q. C#5e+E4e | D5q.+F#4q. D5e+F#4e | D5e+F#4e C#5e+A4e B4e+G4e A4e+F#4e | ' +
          'A4e.+F#4e. G4s+E4s F#4e+D4e D5e+F#4e | D5e+F#4e C#5e+A4e B4e+G4e A4e+F#4e | A4e.+F#4e. G4s+E4s F#4e+D4e F#4e+D4e | ' +
          'F#4e+D4e F#4e+D4e F#4e+D4e F#4s+D4s G4s+E4s | A4q.+F#4q. G4s+E4s F#4s+D4s | ' +
          'E4e+C#4e E4e+C#4e E4e+C#4e E4s+C#4s F#4s+D4s | G4q.+E4q. F#4s+D4s E4s+C#4s | D4e D5q+F#4q B4e+G4e | ' +
          'A4e.+F#4e. G4s+E4s F#4e+D4e G4e+E4e | F#4q+D4q E4q+C#4q | D4h',
        lh:
          'D3q+D4q D3e.+D4e. D3s+D4s | D3q.+D4q. G2e+B3e | A2q+A3q A2q+G3q | D3q.+F#3q. F#3e+D4e | ' +
          'G3q.+D4q. G3e+D4e | A3q. A3e | D3q.+A3q. re | D3h | D3h | D3h | D3h | rq re D3e+A3e | ' +
          'D3e+A3e D3e+A3e D3e+A3e D3e+A3e | G3q.+A3q. A2e+A3e | A2e+A3e A2e+A3e A2e+A3e A2e+A3e | ' +
          'D3q.+F#3q. D3e+D4e | D3q.+D4q. G2e+B3e | A2q+A3q A2e+A3e A2e+G3e | D3h+F#3h',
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
