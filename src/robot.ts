import { PATH } from './curriculum';
import { goTab, type Tab } from './nav';
import { loadProgress, starsOf } from './progress';

/**
 * The shared robot (shared/robotel.v2.js, the same one as in the other Talantul în negoț apps).
 * The engine draws the 3D robot, the question window and the reactions; this file only says what it
 * answers and when it cheers. The script is loaded from index.html; without it (offline, blocked) every
 * function here quietly does nothing and the app works as before.
 */

interface Motor {
  h(tag: string, attrs?: Record<string, unknown>, ...kids: unknown[]): HTMLElement;
  norm(s: string): string;
  init(cfg: Record<string, unknown>): void;
  compune(o: Record<string, unknown>): { noduri: Node[]; gasit: boolean };
  close(): void;
  react(mood: 'happy' | 'worry' | 'sad' | 'ok'): void;
  sarbatoreste(o: { icon?: string; puncte?: number; text?: string; mare?: boolean }): void;
}

const motor = () => (globalThis as { Robotel?: Motor }).Robotel;

interface Faq {
  /** Matched against the question written without diacritics, in lower case. */
  pattern: RegExp;
  question: string;
  /** Text, or a function when the answer depends on the learner (read when the question is asked). */
  answer: string | (() => string);
  go?: { tab: Tab; label: string };
}

/** The learner's own numbers, from the saved progress: stars, pieces tried, best results. */
export function statistics(): string {
  const progress = loadProgress();
  const total = PATH.length * 3;
  const earned = PATH.reduce((sum, p) => sum + starsOf(progress, p.id), 0);
  const tried = PATH.filter((p) => (progress[p.id]?.plays ?? 0) > 0);
  if (tried.length === 0) return `Încă n-ai cântat nicio piesă. Ai 0 din ${total} stele. Alege o piesă și apasă „Începe”.`;
  const plays = tried.reduce((sum, p) => sum + progress[p.id].plays, 0);
  const lines = tried.map((p) => {
    const r = progress[p.id];
    return `${p.title}: ${starsOf(progress, p.id)} din 3 stele, cel mai bun rezultat ${Math.max(r.bestWait, r.bestTempo)}%, cântată de ${r.plays} ori`;
  });
  return `Ai ${earned} din ${total} stele, ai încercat ${tried.length} din ${PATH.length} piese și ai cântat de ${plays} ori în total. ${lines.join('. ')}.`;
}

export const FAQS: Faq[] = [
  {
    pattern: /statistic|progres|rezultat|cum ma descurc|cate stele|cat am|cate piese|ce am cantat|istoric/,
    question: 'Cum mă descurc? (statistici)',
    answer: statistics,
    go: { tab: 'levels', label: 'Vezi piesele' },
  },
  {
    pattern: /orga|conect|usb|midi|cablu|nu vede|nu merge/,
    question: 'Cum conectez orga?',
    answer:
      'Leagă orga la laptop cu un cablu USB, în portul „USB TO HOST”, și pornește-o. Deschide aplicația în Chrome sau Edge, apasă „Conectează orga” și permite accesul la MIDI. Dacă nu o găsește, închide alte programe muzicale deschise.',
    go: { tab: 'midi', label: 'Testează orga' },
  },
  {
    pattern: /stea|stele|steluta|puncte|scor/,
    question: 'Cum primesc stele?',
    answer:
      'Stelele se dau când cânți piesa cu ambele mâini. ★ termini piesa. ★★ o cânți cu cel mult câteva greșeli („Aștept notele”) sau cu un ritm bun, la 60% („Cu tempo”). ★★★ o cânți cu ritm foarte bun, cel puțin 85%, la viteza de 75% sau mai mare.',
    go: { tab: 'levels', label: 'Vezi nivelurile' },
  },
  {
    pattern: /nivel|deblochez|blocat|urmatoarea|urmator|lacat|trec mai departe/,
    question: 'Pot cânta orice piesă?',
    answer:
      'Toate piesele sunt deschise de la început, alegi oricare. Stelele arată cât de bine o cânți; poți reîncerca oricând o piesă ca să ai mai multe.',
    go: { tab: 'levels', label: 'Vezi nivelurile' },
  },
  {
    pattern: /mod|asteapt|tempo|ritm|metronom|viteza|incet|repede/,
    question: 'Ce înseamnă „Aștept notele” și „Cu tempo”?',
    answer:
      'La „Aștept notele” partitura nu merge mai departe până nu cânți nota corectă: poți cânta cât de încet vrei. La „Cu tempo și ritm” auzi un metronom, iar aplicația măsoară cât de aproape de timp ai cântat fiecare notă. Începe cu viteza de 50% sau 75%.',
  },
  {
    pattern: /mana|maini|dreapta|stanga/,
    question: 'Pot exersa cu o singură mână?',
    answer:
      'Da. Înainte de „Începe” alegi „doar dreapta” sau „doar stânga”. E bun pentru învățat, dar stelele se dau doar când cânți cu ambele mâini.',
  },
  {
    pattern: /partitur|musicxml|incarc|adaug|fisier|mxl|descarc|poza/,
    question: 'Cum adaug o partitură?',
    answer:
      'La „Partituri” încarci un fișier MusicXML (.musicxml, .xml sau .mxl), de exemplu exportat din MuseScore. Poți exersa pe el la fel ca la niveluri, dar fără stele.',
    go: { tab: 'scores', label: 'Deschide Partituri' },
  },
  {
    pattern: /acompaniament|stil|ritmuri automate|sunet|aud|zgomot|note in plus/,
    question: 'Orga cântă singură ritmuri, ce fac?',
    answer:
      'Oprește acompaniamentul automat (stilul) al orgii înainte să exersezi: altfel orga trimite note pe care nu le-ai cântat tu, iar aplicația le socotește greșeli.',
  },
];

const SUGGESTIONS = FAQS.slice(0, 4).map((f) => f.question);

export function startRobot(): void {
  const R = motor();
  if (!R) return;
  const { h } = R;

  const card = (f: Faq) =>
    h(
      'div',
      { class: 'helper-card' },
      h('p', {}, h('b', {}, f.question)),
      h('p', {}, typeof f.answer === 'function' ? f.answer() : f.answer),
      f.go
        ? h(
            'button',
            {
              type: 'button',
              class: 'btn sec',
              onclick: () => {
                R.close();
                goTab(f.go!.tab);
              },
            },
            f.go.label,
          )
        : null,
    );

  const nothing = () =>
    h(
      'div',
      { class: 'helper-card' },
      h('p', {}, h('b', {}, 'Nu am găsit un răspuns.')),
      h('p', {}, 'Încearcă cu alte cuvinte, de exemplu „orga”, „stele”, „nivel” sau „partitură”.'),
    );

  R.init({
    titlu: 'Întreabă-mă',
    subtitlu: 'Te ajut cu pianul: orga, stelele, statisticile și partiturile.',
    placeholder: 'Scrie întrebarea ta (ex: cum conectez orga?)',
    nota: 'Răspunsurile sunt pregătite în aplicație. Nu e inteligență artificială.',
    salut: 'Salut! Sunt robotelul tău de pian. Cântăm împreună?',
    sugestii: () => SUGGESTIONS,
    raspunde: (q: string) =>
      R.compune({
        q,
        n: R.norm(q),
        faq: FAQS.map((f) => ({ k: f.pattern, f })),
        hits: [],
        prag: 0,
        same: () => false,
        carduri: { faq: (x: { f: Faq }) => card(x.f), hit: () => h('span'), nimic: nothing },
        cand: () => FAQS.map((f) => ({ label: f.question, n: R.norm(f.question) })),
      }),
  });
}

/** The robot's mood for a finished run: pleased from 85%, fine from 55%, a little worried below. */
export function robotReact(percent: number): void {
  motor()?.react(percent >= 85 ? 'happy' : percent >= 55 ? 'ok' : 'worry');
}

/** A real achievement: the robot jumps and spins; with `stars` a star icon and "+n" appear. */
export function robotCelebrate(o: { stars: number; text: string; big?: boolean }): void {
  motor()?.sarbatoreste({ icon: 'star', puncte: o.stars, text: o.text.slice(0, 60), mare: o.big });
}
