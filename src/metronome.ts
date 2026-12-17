/** A click track on the Web Audio clock, which is far steadier than timers. */

export interface Metronome {
  /** When the first click is heard, in performance.now() milliseconds (output latency included). */
  firstClickAt: number;
  stop: () => void;
}

interface Options {
  beatMs: number;
  /** How many clicks to schedule in all. */
  beats: number;
  /** The first click of every group of this many is higher. */
  beatsPerBar: number;
  /** Gap before the first click, so scheduling is done before it is due. */
  leadMs?: number;
}

/** Returns null when the browser has no Web Audio; the caller then runs silently on performance.now(). */
export function startMetronome({ beatMs, beats, beatsPerBar, leadMs = 150 }: Options): Metronome | null {
  if (typeof AudioContext === 'undefined') return null;
  const ctx = new AudioContext();
  void ctx.resume(); // allowed because a click on "Start" got us here

  const perfNow = performance.now();
  const first = ctx.currentTime + leadMs / 1000;
  const bar = Math.max(1, Math.round(beatsPerBar));

  for (let i = 0; i < beats; i++) {
    const t = first + (i * beatMs) / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = i % bar === 0 ? 1320 : 880;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  // The player keeps time with what they hear, which is later than what was scheduled.
  const latencyMs = (ctx.outputLatency || ctx.baseLatency || 0) * 1000;
  return {
    firstClickAt: perfNow + leadMs + latencyMs,
    stop: () => {
      void ctx.close().catch(() => undefined);
    },
  };
}
