import { afterEach, describe, expect, it, vi } from 'vitest';
import { PATH } from './curriculum';
import { FAQS, startRobot } from './robot';

interface Answer { gasit: boolean; tema?: { nume: string; text: string; exemple: string[]; exercitiu: { text: string; buton: string } } }

function start(): { teme: boolean; raspunde(q: string): Answer; pasi(): { text: string }[] } {
  let cfg: unknown;
  const motor = {
    h: () => ({}),
    norm: (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
    init: (c: unknown) => { cfg = c; },
    compune: (o: { n: string; faq: { k: RegExp }[] }) => ({ noduri: [], gasit: o.faq.some((f) => f.k.test(o.n)) }),
  };
  vi.stubGlobal('Robotel', motor);
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  startRobot();
  return cfg as ReturnType<typeof start>;
}

describe('robot follow-ups', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('remembers what was asked, with its example and the next piece as the exercise', () => {
    const r = start().raspunde('Cum primesc stele?');
    expect(r.tema?.nume).toBe('Cum primesc stele');
    expect(r.tema?.exemple).toHaveLength(1);
    expect(r.tema?.exercitiu.text).toContain(PATH[0].title);
  });

  it('has nothing to continue after an unknown question', () => {
    const cfg = start();
    expect(cfg.teme).toBe(true);
    expect(cfg.raspunde('blorg').tema).toBeUndefined();
    expect(cfg.pasi()[0].text).toContain(PATH[0].title);
  });

  it('every question answers itself', () => {
    const cfg = start();
    for (const f of FAQS) expect(cfg.raspunde(f.question).tema?.text, f.question).toBe(f.answer);
  });
});
