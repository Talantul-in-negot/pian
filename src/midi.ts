/** Pure helpers for raw MIDI messages. No browser APIs, so they are easy to test. */

export type MidiEvent =
  | { type: 'noteOn'; note: number; velocity: number; channel: number }
  | { type: 'noteOff'; note: number; channel: number };

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** MIDI note number to name, with middle C (60) as C4. */
export function noteName(note: number): string {
  return `${NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
}

export function isBlackKey(note: number): boolean {
  return [1, 3, 6, 8, 10].includes(note % 12);
}

/**
 * Parse one raw MIDI message. Only note on/off are returned; everything else
 * (clock, active sensing, pedal, pitch bend...) gives null. A note-on with
 * velocity 0 is a note-off, as the MIDI spec says. Channels are numbered 1-16.
 */
export function parseMidiMessage(data: ArrayLike<number>): MidiEvent | null {
  if (data.length < 3) return null;
  const status = data[0] & 0xf0;
  const channel = (data[0] & 0x0f) + 1;
  const note = data[1];
  const velocity = data[2];
  if (status === 0x90 && velocity > 0) return { type: 'noteOn', note, velocity, channel };
  if (status === 0x80 || status === 0x90) return { type: 'noteOff', note, channel };
  return null;
}

/** Yamaha PSR-EW410: 76 keys, E1 (28) to G7 (103). */
export const KEY_RANGE = { low: 28, high: 103 } as const;
