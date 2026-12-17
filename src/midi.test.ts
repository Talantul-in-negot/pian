import { describe, expect, it } from 'vitest';
import { isBlackKey, noteName, parseMidiMessage } from './midi';

describe('noteName', () => {
  it('names middle C as C4 and the keyboard ends correctly', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(61)).toBe('C#4');
    expect(noteName(28)).toBe('E1');
    expect(noteName(103)).toBe('G7');
  });
});

describe('isBlackKey', () => {
  it('recognises sharps', () => {
    expect([60, 62, 64].some(isBlackKey)).toBe(false);
    expect([61, 63, 66, 68, 70].every(isBlackKey)).toBe(true);
  });
});

describe('parseMidiMessage', () => {
  it('parses note on with velocity and channel', () => {
    expect(parseMidiMessage([0x90, 60, 100])).toEqual({ type: 'noteOn', note: 60, velocity: 100, channel: 1 });
    expect(parseMidiMessage([0x93, 72, 40])).toEqual({ type: 'noteOn', note: 72, velocity: 40, channel: 4 });
  });

  it('treats note on with velocity 0 as note off', () => {
    expect(parseMidiMessage([0x90, 60, 0])).toEqual({ type: 'noteOff', note: 60, channel: 1 });
  });

  it('parses note off', () => {
    expect(parseMidiMessage([0x80, 60, 64])).toEqual({ type: 'noteOff', note: 60, channel: 1 });
  });

  it('ignores clock, active sensing, pedal and short messages', () => {
    expect(parseMidiMessage([0xf8])).toBeNull();
    expect(parseMidiMessage([0xfe])).toBeNull();
    expect(parseMidiMessage([0xb0, 64, 127])).toBeNull();
    expect(parseMidiMessage([0x90, 60])).toBeNull();
  });
});
