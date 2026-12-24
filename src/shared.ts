/**
 * The shared modules of the Talantul în negoț apps (shared/statistici.v1.js and shared/recompense.v1.js), the same
 * ones the other apps use: the robot answers "Cum mă descurc?" from the statistics log, and XP, levels, badges and
 * days in a row come from the rewards engine, which also makes the robot cheer. Both are loaded from index.html;
 * without them (offline, blocked) every function here quietly does nothing.
 */
import type { Result } from './progress';

interface Statistici {
  start(cfg: Record<string, unknown>): void;
  log(app: string, ev: Record<string, unknown>): void;
  variante(q: unknown): unknown;
}
interface Recompense {
  start(cfg: Record<string, unknown>): void;
}

const g = globalThis as { Statistici?: Statistici; Recompense?: Recompense };
const APP = 'pian';
const LABEL = 'Pian';

/** A run counts as a good answer from this percentage (the same bar as 2 stars in tempo mode). */
export const GOOD_RUN = 60;

export function startShared(): void {
  try {
    g.Statistici?.start({ app: APP, eticheta: LABEL, player: false }); // the runs log themselves, see recordRun
    document.addEventListener('exercitii:raspuns', (e) => {
      const d = (e as CustomEvent<QuizAnswer>).detail;
      if (!d.q.sec) return; // a finished run
      g.Statistici?.log(APP, { e: LABEL, s: d.q.sec, ok: d.ok, q: d.q.q, c: d.sol, a: d.dat, k: d.q.cheieStat, v: g.Statistici.variante(d.q) });
    });
    g.Recompense?.start({
      cheie: 'pian-xp',
      insigne: [
        { id: 'pian-prima', ic: '🎹', nume: 'Prima piesă', desc: 'Prima piesă cântată bine, cu ambele mâini', numara: (ev: Run) => ev.bun && ev.maini === 'both', prag: 1 },
        { id: 'pian-3stele', ic: '⭐', nume: 'Trei stele', desc: 'Trei stele la o piesă', numara: (ev: Run) => ev.stele === 3, prag: 1 },
        { id: 'pian-5piese', ic: '🎼', nume: 'Cinci piese', desc: 'Prima stea la cinci piese', numara: (ev: Run) => ev.piesaNoua, prag: 5 },
        { id: 'pian-sut', ic: '💯', nume: 'Fără nicio greșeală', desc: 'O piesă cântată 100%', numara: (ev: Run) => ev.procent === 100, prag: 1 },
      ],
    });
  } catch {
    /* the shared modules are optional */
  }
}

/** An answer to one of the robot's questions (shared/exercitii.v1.js). */
interface QuizAnswer {
  q: { q: string; sec?: string; cheieStat?: string };
  ok: boolean;
  sol?: string;
  dat?: string;
}

interface Run {
  bun?: boolean;
  maini?: string;
  stele?: number;
  piesaNoua?: boolean;
  procent?: number;
}

/**
 * One finished run, written to the statistics (the piece is the "section", a run under the bar is a mistake to take
 * again) and given to the rewards engine as a correct or wrong answer (XP, the streak, badges, the robot cheering).
 */
export function recordRun(piece: { id: string; title: string }, r: Result, stars: number, firstStar: boolean): void {
  const good = r.percent >= GOOD_RUN;
  const mode = r.mode === 'tempo' ? 'cu tempo' : 'aștept notele';
  try {
    g.Statistici?.log(APP, { e: LABEL, s: piece.title, ok: good, q: `${piece.title} (${mode})`, c: `cel puțin ${GOOD_RUN}%`, a: `${r.percent}%` });
    document.dispatchEvent(
      new CustomEvent('exercitii:raspuns', {
        detail: {
          ok: good,
          mod: r.mode === 'tempo' ? 'test' : 'exersare',
          q: { q: piece.title },
          bun: good,
          maini: r.hand,
          stele: stars,
          piesaNoua: firstStar,
          procent: r.percent,
        },
      }),
    );
  } catch {
    /* the shared modules are optional */
  }
}
