// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { MAX_NOTES, midiScoreToMusicXml, parseMidiFile } from './midiFile';
import { parseMusicXml } from './score';

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** A format-0 file, 96 ticks per quarter: C4, E4 (a quarter each) then the chord C4+G4 for a half, tempo 120. */
function tinyMidi(): Uint8Array {
  const track = [
    0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, // tempo: 500000 us per quarter
    0, 0x90, 60, 80, 96, 0x80, 60, 0, // C4, one quarter
    0, 0x90, 64, 80, 96, 0x80, 64, 0, // E4, one quarter
    0, 0x90, 60, 80, 0, 0x90, 67, 80, 0x81, 0x40, 0x80, 60, 0, 0, 0x80, 67, 0, // C4+G4, a half
    0, 0xff, 0x2f, 0,
  ];
  return new Uint8Array([...ascii('MThd'), ...u32(6), 0, 0, 0, 1, 0, 96, ...ascii('MTrk'), ...u32(track.length), ...track]);
}

describe('importing a MIDI file', () => {
  it('reads notes, chords and tempo', () => {
    const s = parseMidiFile(tinyMidi(), 'Mic');
    expect(s.tempo).toBeCloseTo(120);
    expect(s.notes.map((n) => [n.midi, n.start, n.duration])).toEqual([
      [60, 0, 1], [64, 1, 1], [60, 2, 2], [67, 2, 2],
    ]);
    expect(s.totalBeats).toBe(4);
    expect(s.measures).toBe(1);
  });

  it('becomes a score the app can read, with the same notes', () => {
    const score = parseMusicXml(midiScoreToMusicXml(parseMidiFile(tinyMidi(), 'Mic')));
    expect(score.notes.map((n) => [n.midi, n.start, n.duration])).toEqual([
      [60, 0, 1], [64, 1, 1], [60, 2, 2], [67, 2, 2],
    ]);
  });

  it('keeps the tempo and leaves out the percussion channel', () => {
    const drums = [0, 0x99, 36, 100, 96, 0x89, 36, 0]; // channel 10 (index 9): a drum hit
    const base = Array.from(tinyMidi());
    const trackStart = base.indexOf(0x4d, 14) + 8; // "MTrk" + length
    const withDrums = [...base.slice(0, trackStart), ...drums, ...base.slice(trackStart)];
    const len = withDrums.length - (trackStart - 4) - 4 - 0;
    withDrums.splice(trackStart - 4, 4, ...u32(len));
    const s = parseMidiFile(new Uint8Array(withDrums), 'Mic');
    expect(s.notes.map((n) => n.midi)).toEqual([60, 64, 60, 67]);
    const score = parseMusicXml(midiScoreToMusicXml(s));
    expect(score.tempo).toBe(120);
  });

  it('refuses a file with too many notes', () => {
    const events: number[] = [];
    for (let i = 0; i < MAX_NOTES + 1; i++) events.push(0, 0x90, 60, 80, 1, 0x80, 60, 0);
    const track = [...events, 0, 0xff, 0x2f, 0];
    const bytes = new Uint8Array([...ascii('MThd'), ...u32(6), 0, 0, 0, 1, 0, 96, ...ascii('MTrk'), ...u32(track.length), ...track]);
    expect(() => parseMidiFile(bytes)).toThrow(/prea multe note/);
  });

  it('rejects files that are not MIDI, truncated, or empty', () => {
    expect(() => parseMidiFile(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]))).toThrow(/invalid/i);
    expect(() => parseMidiFile(tinyMidi().slice(0, 30))).toThrow();
    const empty = [...ascii('MThd'), ...u32(6), 0, 0, 0, 1, 0, 96, ...ascii('MTrk'), ...u32(4), 0, 0xff, 0x2f, 0];
    expect(() => parseMidiFile(new Uint8Array(empty))).toThrow(/nu conține note/);
  });
});

describe('silences and time signatures', () => {
  const v = (n: number) => (n < 128 ? [n] : [0x80 | (n >> 7), n & 127]);
  const file = (events: number[]) => {
    const track = [...events, 0, 0xff, 0x2f, 0];
    return new Uint8Array([...ascii('MThd'), ...u32(6), 0, 0, 0, 1, 0, 96, ...ascii('MTrk'), ...u32(track.length), ...track]);
  };
  const note = (wait: number, midi: number, ticks: number) => [...v(wait), 0x90, midi, 90, ...v(ticks), 0x80, midi, 0];
  const read = (events: number[]) => parseMusicXml(midiScoreToMusicXml(parseMidiFile(file(events))));

  it('keeps every note where it was played, ties over bar lines, and fills a legato gap', () => {
    // a beat of rest, a quarter released a little early, then a note held from beat 2 to beat 5
    const score = read([...note(96, 60, 88), ...note(8, 62, 96 * 3), ...note(96 * 3, 64, 96 * 3)]);
    expect(score.notes.map((n) => [n.midi, n.start, n.duration])).toEqual([[60, 1, 1], [62, 2, 3], [64, 8, 3]]);
  });

  it('reads 3/4', () => {
    const score = read([0, 0xff, 0x58, 4, 3, 2, 24, 8, ...note(0, 60, 96), ...note(96 * 2, 62, 96 * 3)]);
    expect(score.beatsPerBar).toBe(3);
    expect(score.measures).toBe(2);
    expect(score.notes.map((n) => [n.start, n.measure])).toEqual([[0, 1], [3, 2]]);
  });
});
