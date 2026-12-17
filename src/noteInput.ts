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
