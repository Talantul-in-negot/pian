/**
 * Writing a piece by playing it: turns the keys struck on the organ into tokens of the notation (see curriculum.ts),
 * adds them to a hand's text and closes a bar when it is full. Pure functions, so they can be tested.
 */
import { beatsPerBarOf, tokenBeats } from './curriculum';

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export type Length = 'w' | 'h' | 'q' | 'e' | 's';

/** A MIDI note as written in the notation (C4 = 60), spelled with sharps or flats after the key signature. */
export function spell(midi: number, fifths = 0): string {
  const name = (fifths < 0 ? FLATS : SHARPS)[((midi % 12) + 12) % 12];
  return `${name}${Math.floor(midi / 12) - 1}`;
}

const dur = (length: Length, dotted: boolean) => `${length}${dotted ? '.' : ''}`;

/** The token for notes struck together (a chord when there are several), or a rest when there are none. */
export function noteToken(midis: number[], length: Length, dotted: boolean, fifths = 0): string {
  if (midis.length === 0) return `r${dur(length, dotted)}`;
  const sorted = [...new Set(midis)].sort((a, b) => a - b);
  return sorted.map((m) => `${spell(m, fifths)}${dur(length, dotted)}`).join('+');
}

/** Beats already written in the bar being filled (after the last bar line). */
export function beatsInLastBar(text: string): number {
  const last = text.split('|').pop() ?? '';
  return last
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .reduce((sum, t) => sum + tokenBeats(t), 0);
}

/** Add a token to the hand's text; when it fills the bar, a bar line follows (the learner never types "|"). */
export function appendToken(text: string, token: string, time?: [number, number]): string {
  const filled = beatsInLastBar(text) + tokenBeats(token) >= beatsPerBarOf(time) - 1e-9;
  const base = text.trimEnd();
  const sep = base === '' ? '' : ' ';
  return `${base}${sep}${token}${filled ? ' |' : ''}`.trimStart();
}

/** Remove the last note (and the bar line after it, if the bar was closed). */
export function removeLast(text: string): string {
  const cut = tidy(text);
  const i = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('|'));
  return i < 0 ? '' : cut.slice(0, i + 1).trimEnd();
}

/** A trailing bar line (a bar just filled) is not a bar of its own: drop it before building the piece. */
export const tidy = (text: string): string => text.trim().replace(/\|\s*$/, '').trim();

/** The bars of a hand's text, without empty ones. */
export const bars = (text: string): string[] =>
  tidy(text)
    .split('|')
    .map((b) => b.trim())
    .filter(Boolean);

/** Replace bars `from` to `to` (1-based, as numbered on the score) with the bars of `section`; the others stay. */
export function replaceBars(text: string, from: number, to: number, section: string): string {
  const all = bars(text);
  const lo = Math.max(1, Math.min(from, to));
  const hi = Math.max(lo, Math.max(from, to));
  return [...all.slice(0, lo - 1), ...bars(section), ...all.slice(hi)].join(' | ');
}

/** One note of a hand's text, where it is, and the finger written on it. */
export interface NoteRef {
  /** 0-based bar, position of the note or chord in the bar, and note inside the chord. */
  bar: number;
  token: number;
  note: number;
  name: string;
  finger: string | null;
  circled: boolean;
  /** A circle around the note itself. */
  marked: boolean;
  /** An arc to a later note: above, below or none; and how many notes further it ends. */
  arc: Arc | null;
  span: number;
}

export type Arc = 's' | 'j';

const ARC = /~([sj])(\d*)$/;
/** A note of the notation without its arc, and the arc's text. */
const splitArc = (part: string) => [part.replace(ARC, ''), ARC.exec(part)?.[0] ?? ''] as const;

/** Every note of a hand's text (rests left out), bar by bar. */
export function listNotes(text: string): NoteRef[] {
  return bars(text).flatMap((b, bar) =>
    b.split(/\s+/).flatMap((tok, token) =>
      tok.startsWith('r')
        ? []
        : tok.split('+').map((whole, note) => {
            const [part, arc] = splitArc(whole);
            const f = /\^([1-5]{1,2})(o?)!?$/.exec(part);
            return { bar, token, note, name: part.replace(/[whqes]\.?(\^[1-5]{1,2}o?)?!?$/, ''), finger: f ? f[1] : null, circled: !!f?.[2], marked: part.endsWith('!'), arc: (arc[1] || null) as Arc | null, span: Number(arc.slice(2)) || 1 };
          }),
    ),
  );
}

/** Put (or, with `finger` null, take away) the finger number of one note; the rest of the text stays. */
export function setFinger(text: string, at: Pick<NoteRef, 'bar' | 'token' | 'note'>, finger: string | null, circled = false): string {
  return bars(text)
    .map((b, bar) =>
      bar !== at.bar
        ? b
        : b
            .split(/\s+/)
            .map((tok, token) =>
              token !== at.token
                ? tok
                : tok
                    .split('+')
                    .map((whole, note) => {
                      if (note !== at.note) return whole;
                      const [part, arc] = splitArc(whole);
                      const mark = part.endsWith('!') ? '!' : '';
                      const plain = part.replace(/(\^[1-5]{1,2}o?)?!?$/, '');
                      return (finger ? `${plain}^${finger}${circled ? 'o' : ''}` : plain) + mark + arc;
                    })
                    .join('+'),
            )
            .join(' '),
    )
    .join(' | ');
}

/** Circle one note, or take its circle away. */
export function setMark(text: string, at: Pick<NoteRef, 'bar' | 'token' | 'note'>, on: boolean): string {
  return bars(text)
    .map((b, bar) =>
      bar !== at.bar
        ? b
        : b
            .split(/\s+/)
            .map((tok, token) =>
              token !== at.token
                ? tok
                : tok
                    .split('+')
                    .map((whole, note) => {
                      if (note !== at.note) return whole;
                      const [part, arc] = splitArc(whole);
                      return part.replace(/!$/, '') + (on ? '!' : '') + arc;
                    })
                    .join('+'),
            )
            .join(' '),
    )
    .join(' | ');
}

/**
 * Circle every note starting from `from` and before `before`, in each of the hands given; if all of them are circled
 * already, take the circles away.
 */
export function markSection(hands: string[], from: number, before: number): string[] {
  const inside = hands.map((text) => timedNotes(text).filter((n) => n.start >= from - 1e-3 && n.start < before - 1e-3));
  const on = !inside.every((notes) => notes.every((n) => n.marked));
  return hands.map((text, i) => inside[i].reduce((t, n) => setMark(t, n, on), text));
}

/** The beat of the next note or rest after this one in a hand; Infinity at the end. */
export function nextBeat(text: string, beat: number): number {
  return Math.min(...[...timedNotes(text), ...timedRests(text)].map((n) => n.start).filter((start) => start > beat + 1e-3));
}

/** Draw an arc from one note to the one `span` notes further, above or below; null takes it away. */
export function setArc(text: string, at: Pick<NoteRef, 'bar' | 'token' | 'note'>, arc: Arc | null, span = 1): string {
  const all = bars(text).map((b) => b.split(/\s+/));
  const parts = all[at.bar][at.token].split('+');
  parts[at.note] = splitArc(parts[at.note])[0] + (arc ? `~${arc}${span > 1 ? span : ''}` : '');
  all[at.bar][at.token] = parts.join('+');
  return all.map((b) => b.join(' ')).join(' | ');
}

/** Where a note is in a hand's text. */
export type At = Pick<NoteRef, 'bar' | 'token' | 'note'>;

const tokensOf = (text: string) => bars(text).map((b) => b.split(/\s+/));
const join = (all: string[][]) => all.map((b) => b.join(' ')).join(' | ');

/** Every note with the beat it starts on, counted from the start of the piece. */
export function timedNotes(text: string): (NoteRef & { start: number })[] {
  const starts: number[][] = [];
  let beat = 0;
  for (const bar of tokensOf(text)) {
    starts.push(
      bar.map((token) => {
        const at = beat;
        beat += tokenBeats(token);
        return at;
      }),
    );
  }
  return listNotes(text).map((n) => ({ ...n, start: starts[n.bar][n.token] }));
}

/** Rests that add up to `beats`. */
function rests(beats: number): string[] {
  const out: string[] = [];
  let left = beats;
  for (const [length, size] of [['w', 4], ['h', 2], ['q', 1], ['e', 0.5], ['s', 0.25]] as const) {
    while (left >= size - 1e-9) {
      out.push(`r${length}`);
      left -= size;
    }
  }
  return out;
}

/**
 * Give a note (with its whole chord) another length, keeping the bar's total: a shorter note is followed by a rest; a
 * longer one takes its room from the rests right after it, and throws when there are not enough of them.
 */
export function setLength(text: string, at: At, length: Length, dotted: boolean): string {
  const all = tokensOf(text);
  const bar = all[at.bar];
  const to = `${length}${dotted ? '.' : ''}`;
  const changed = bar[at.token].startsWith('r')
    ? `r${to}`
    : bar[at.token]
        .split('+')
        .map((part) => part.replace(/[whqes]\.?(?=(\^[1-5]{1,2}o?)?!?(~[sj]\d*)?$)/, to))
        .join('+');
  let diff = tokenBeats(bar[at.token]) - tokenBeats(changed);
  let next = at.token + 1;
  while (diff < -1e-9 && next < bar.length && bar[next].startsWith('r')) diff += tokenBeats(bar[next++]);
  if (diff < -1e-9) {
    throw new Error('Nu încape în măsură. Șterge mai întâi nota de după (devine pauză), apoi mărește-o pe aceasta.');
  }
  bar.splice(at.token, next - at.token, changed, ...rests(diff));
  return join(all);
}

/** Move one note up or down by half steps; finger and circle stay. */
export function transposeNote(text: string, at: At, steps: number, fifths = 0): string {
  const all = tokensOf(text);
  const parts = all[at.bar][at.token].split('+');
  const m = /^([A-G])([#b]?)(\d)(.*)$/.exec(parts[at.note]);
  if (!m) return text;
  const midi = 12 * (Number(m[3]) + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1] as 'C']! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  const next = midi + steps;
  if (next < 21 || next > 108) return text; // off the piano
  parts[at.note] = `${spell(next, fifths)}${m[4]}`;
  all[at.bar][at.token] = parts.join('+');
  return join(all);
}

/** Take a note away: out of its chord, or, when it is alone, a rest of the same length takes its place. */
export function removeNote(text: string, at: At): string {
  const all = tokensOf(text);
  const parts = all[at.bar][at.token].split('+');
  if (parts.length > 1) {
    parts.splice(at.note, 1);
    all[at.bar][at.token] = parts.join('+');
  } else {
    const len = /[whqes]\.?/.exec(parts[0].replace(/^[A-G][#b]?\d/, ''))![0];
    all[at.bar][at.token] = `r${len}`;
  }
  return join(all);
}

/** The MIDI number of a note name as written in the notation ("C4" = 60). */
export function midiOfName(name: string): number {
  const m = /^([A-G])([#b]?)(\d)/.exec(name)!;
  return 12 * (Number(m[3]) + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1] as 'C']! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** Every rest with the beat it starts on. */
export function timedRests(text: string): (At & { start: number })[] {
  const out: (At & { start: number })[] = [];
  let beat = 0;
  tokensOf(text).forEach((bar, b) =>
    bar.forEach((token, t) => {
      if (token.startsWith('r')) out.push({ bar: b, token: t, note: 0, start: beat });
      beat += tokenBeats(token);
    }),
  );
  return out;
}

/** A note of the same length in place of a rest. */
export function restToNote(text: string, at: At, name: string): string {
  const all = tokensOf(text);
  const rest = all[at.bar][at.token];
  if (!rest.startsWith('r')) return text;
  all[at.bar][at.token] = `${name}${rest.slice(1)}`;
  return join(all);
}

/** Take a rest away: the note (or rest) before it in the bar lasts that much longer. Throws when no value fits. */
export function removeRest(text: string, at: At): string {
  const all = tokensOf(text);
  const bar = all[at.bar];
  if (!bar[at.token]?.startsWith('r')) return text;
  const prev = bar[at.token - 1];
  if (prev !== undefined) {
    const total = tokenBeats(prev) + tokenBeats(bar[at.token]);
    for (const length of ['w', 'h', 'q', 'e', 's'] as const) {
      for (const dot of ['', '.']) {
        const longer = prev.startsWith('r')
          ? `r${length}${dot}`
          : prev
              .split('+')
              .map((part) => part.replace(/[whqes]\.?(?=(\^[1-5]{1,2}o?)?!?(~[sj]\d*)?$)/, `${length}${dot}`))
              .join('+');
        if (!(dot && length === 's') && Math.abs(tokenBeats(longer) - total) < 1e-9) {
          bar.splice(at.token - 1, 2, longer);
          return join(all);
        }
      }
    }
  }
  throw new Error('Pauza nu poate fi scoasă fără să rămână măsura incompletă. Apasă „pune notă aici” în locul ei.');
}

const SHARP_ORDER = 'FCGDAEB';

/** What the key signature does to a letter: 1 sharp, -1 flat, 0 nothing. */
function keyAlter(fifths: number, letter: string): number {
  const i = SHARP_ORDER.indexOf(letter);
  if (fifths > 0) return i < fifths ? 1 : 0;
  return 6 - i < -fifths ? -1 : 0;
}

/**
 * Another key signature: the notes stay on their lines, so those that followed the old signature follow the new one.
 * A note with its own sharp, flat or natural keeps it.
 */
export function changeKey(text: string, from: number, to: number): string {
  return text.replace(/([A-G])([#b]?)(?=\d)/g, (all, letter: string, sign: string) => {
    const alter = sign === '#' ? 1 : sign === 'b' ? -1 : 0;
    if (alter !== keyAlter(from, letter)) return all;
    const next = keyAlter(to, letter);
    return `${letter}${next === 1 ? '#' : next === -1 ? 'b' : ''}`;
  });
}

const PITCH = /[A-G][#b]?(?=\d)/g;

/**
 * changeKey that can be undone. A new signature may cover a note that had its own sharp or flat, so going back would
 * not know it was its own. A bar whose pitches are still the ones the piece was written with (`written`, in the
 * signature `writtenFifths`) is therefore worked out from that writing; fingering, circles and lengths stay.
 */
export function rekey(text: string, from: number, to: number, written: string, writtenFifths: number): string {
  const source = bars(written);
  return bars(text)
    .map((bar, i) => {
      const pitches = (fifths: number) => changeKey(source[i] ?? '', writtenFifths, fifths).match(PITCH) ?? [];
      if (pitches(from).join() !== (bar.match(PITCH) ?? []).join()) return changeKey(bar, from, to);
      const next = pitches(to);
      let k = 0;
      return bar.replace(PITCH, () => next[k++]);
    })
    .join(' | ');
}
