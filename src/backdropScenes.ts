/**
 * Illustrations for the page background: Bible people who played or sang to God, drawn as simple soft silhouettes in SVG
 * (so there is nothing to download and they stay sharp at any size). Each scene is a 1200x800 picture.
 */

export interface Scene {
  caption: string;
  svg: string;
}

const SKIN = '#e0b48c';
const INK = '#5b4a3a';

const person = (x: number, y: number, s: number, robe: string, o: { sit?: boolean; hat?: string; hatColor?: string } = {}) => {
  const top = o.sit ? y - 105 * s : y - 150 * s;
  const flare = (o.sit ? 48 : 40) * s;
  const hat = o.hat ?? 'cap';
  const hc = o.hatColor ?? '#f4efe4';
  const headY = top - 22 * s;
  const cover =
    hat === 'turban'
      ? `<path d="M${x - 23 * s} ${headY - 2 * s} Q${x} ${headY - 40 * s} ${x + 23 * s} ${headY - 2 * s} Q${x} ${headY + 4 * s} ${x - 23 * s} ${headY - 2 * s}Z" fill="${hc}"/>`
      : hat === 'cap'
        ? `<path d="M${x - 20 * s} ${headY - 4 * s} Q${x} ${headY - 30 * s} ${x + 20 * s} ${headY - 4 * s}Z" fill="${hc}"/>`
        : hat === 'veil'
          ? `<path d="M${x - 22 * s} ${headY} Q${x} ${headY - 34 * s} ${x + 22 * s} ${headY} L${x + 30 * s} ${top + 40 * s} L${x - 30 * s} ${top + 40 * s}Z" fill="${hc}" opacity=".9"/>`
          : '';
  return (
    `<path d="M${x - 26 * s} ${top} L${x + 26 * s} ${top} L${x + flare} ${y} L${x - flare} ${y}Z" fill="${robe}"/>` +
    `<path d="M${x - 26 * s} ${top + 28 * s} L${x + 26 * s} ${top + 28 * s}" stroke="#ffffff" stroke-opacity=".35" stroke-width="${6 * s}"/>` +
    `<circle cx="${x}" cy="${headY}" r="${19 * s}" fill="${SKIN}"/>` +
    cover
  );
};

const arm = (x1: number, y1: number, x2: number, y2: number, s: number, c: string) =>
  `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${c}" stroke-width="${13 * s}" stroke-linecap="round"/><circle cx="${x2}" cy="${y2}" r="${6 * s}" fill="${SKIN}"/>`;

/** A triangular harp, standing on its base at (x, y). */
const harp = (x: number, y: number, s: number) => {
  let strings = '';
  for (let i = 1; i < 7; i++) {
    const sx = x + i * 11.5 * s;
    strings += `<line x1="${sx}" y1="${y - (130 - i * 5) * s}" x2="${sx}" y2="${y - (i * 3) * s}" stroke="#fff6d8" stroke-width="${1.8 * s}"/>`;
  }
  return (
    `<path d="M${x} ${y} L${x} ${y - 130 * s} Q${x + 45 * s} ${y - 125 * s} ${x + 80 * s} ${y - 100 * s} L${x + 80 * s} ${y - 20 * s} Z" fill="#b98a4a" stroke="${INK}" stroke-width="${3 * s}" stroke-linejoin="round"/>` +
    strings
  );
};

/** The kinnor, a small lyre, with its base at (x, y). */
const lyre = (x: number, y: number, s: number) =>
  `<path d="M${x - 36 * s} ${y - 95 * s} Q${x - 44 * s} ${y} ${x} ${y} Q${x + 44 * s} ${y} ${x + 36 * s} ${y - 95 * s}" fill="none" stroke="#a9763a" stroke-width="${7 * s}" stroke-linecap="round"/>` +
  `<line x1="${x - 38 * s}" y1="${y - 92 * s}" x2="${x + 38 * s}" y2="${y - 92 * s}" stroke="#a9763a" stroke-width="${6 * s}"/>` +
  [-18, -6, 6, 18].map((d) => `<line x1="${x + d * s}" y1="${y - 90 * s}" x2="${x + d * 0.7 * s}" y2="${y - 8 * s}" stroke="#fff6d8" stroke-width="${1.8 * s}"/>`).join('');

/** A straight trumpet (hatzotzerah) held at (x, y), pointing up and to the right by `deg` degrees from straight up. */
const trumpet = (x: number, y: number, s: number, deg: number) =>
  `<g transform="translate(${x} ${y}) rotate(${deg})"><rect x="${-3 * s}" y="${-170 * s}" width="${6 * s}" height="${170 * s}" fill="#d8b24a"/><path d="M${-3 * s} ${-170 * s} L${-16 * s} ${-205 * s} L${16 * s} ${-205 * s} L${3 * s} ${-170 * s}Z" fill="#e6c25c"/></g>`;

const cymbals = (x: number, y: number, s: number) =>
  `<ellipse cx="${x - 16 * s}" cy="${y}" rx="${9 * s}" ry="${30 * s}" fill="#d8b24a" stroke="${INK}" stroke-width="${2 * s}"/><ellipse cx="${x + 16 * s}" cy="${y}" rx="${9 * s}" ry="${30 * s}" fill="#e6c25c" stroke="${INK}" stroke-width="${2 * s}"/>`;

const tambourine = (x: number, y: number, s: number) =>
  `<circle cx="${x}" cy="${y}" r="${30 * s}" fill="#e7cf9a" stroke="#a9763a" stroke-width="${6 * s}"/>` +
  [0, 60, 120, 180, 240, 300].map((a) => `<circle cx="${x + 30 * s * Math.cos((a * Math.PI) / 180)}" cy="${y + 30 * s * Math.sin((a * Math.PI) / 180)}" r="${4.5 * s}" fill="#d8b24a"/>`).join('');

const flute = (x: number, y: number, s: number) =>
  `<line x1="${x - 55 * s}" y1="${y + 12 * s}" x2="${x + 55 * s}" y2="${y - 12 * s}" stroke="#a9763a" stroke-width="${7 * s}" stroke-linecap="round"/>`;

const sky = (id: string, top: string, bottom: string) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#${id})"/>`;

const hills = (back: string, mid: string, front: string) =>
  `<path d="M0 560 Q200 470 420 540 T820 520 T1200 500 L1200 800 L0 800Z" fill="${back}"/>` +
  `<path d="M0 640 Q260 560 520 630 T1000 610 T1200 600 L1200 800 L0 800Z" fill="${mid}"/>` +
  `<path d="M0 720 Q300 670 600 715 T1200 700 L1200 800 L0 800Z" fill="${front}"/>`;

const sun = (x: number, y: number, r: number, c: string) =>
  `<circle cx="${x}" cy="${y}" r="${r * 1.8}" fill="${c}" opacity=".25"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity=".9"/>`;

const stars = (pts: [number, number][]) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#fff8dc"/>`).join('');

const sheep = (x: number, y: number, s: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="${34 * s}" ry="${22 * s}" fill="#f7f4ec"/><circle cx="${x + 34 * s}" cy="${y - 4 * s}" r="${11 * s}" fill="#5b4a3a"/><rect x="${x - 20 * s}" y="${y + 14 * s}" width="${6 * s}" height="${18 * s}" fill="#5b4a3a"/><rect x="${x + 12 * s}" y="${y + 14 * s}" width="${6 * s}" height="${18 * s}" fill="#5b4a3a"/>`;

const column = (x: number, w: number, c: string) =>
  `<rect x="${x}" y="150" width="${w}" height="560" fill="${c}"/><rect x="${x - 14}" y="130" width="${w + 28}" height="26" fill="${c}"/><rect x="${x - 14}" y="700" width="${w + 28}" height="22" fill="${c}"/>`;

export const SCENES: Scene[] = [
  {
    caption: 'David cântă la harfă pentru Saul · 1 Samuel 16:23',
    svg:
      sky('s1', '#f7d9a6', '#cfe4ee') +
      sun(930, 250, 70, '#f4b860') +
      hills('#bcd3a4', '#a7c78d', '#8fb678') +
      sheep(250, 690, 1.1) + sheep(420, 720, 0.9) + sheep(900, 705, 1) +
      person(640, 700, 1.7, '#9a6b4b', { sit: true }) +
      harp(690, 650, 1.6) +
      arm(612, 560, 700, 520, 1.7, '#9a6b4b') + arm(668, 560, 745, 570, 1.7, '#9a6b4b'),
  },
  {
    caption: 'Fiii lui Core, leviți cântăreți · 2 Cronici 20:19',
    svg:
      sky('s2', '#f5ecd5', '#e1ebf0') +
      column(120, 70, '#e8dcc0') + column(1010, 70, '#e8dcc0') +
      `<path d="M120 150 Q600 20 1080 150Z" fill="#eadfc6"/>` +
      hills('#d9d2b8', '#cdc5a6', '#bfb78f') +
      person(380, 710, 1.7, '#6b87a8', { hat: 'turban' }) + lyre(450, 650, 1.5) +
      arm(350, 500, 430, 560, 1.7, '#6b87a8') + arm(412, 500, 470, 540, 1.7, '#6b87a8') +
      person(620, 710, 1.7, '#b7777a', { hat: 'turban' }) + harp(650, 660, 1.4) +
      arm(595, 500, 660, 520, 1.7, '#b7777a') + arm(645, 500, 700, 560, 1.7, '#b7777a') +
      person(860, 710, 1.7, '#6e9c84', { hat: 'turban' }) + cymbals(860, 540, 1.6) +
      arm(836, 500, 848, 545, 1.7, '#6e9c84') + arm(884, 500, 876, 545, 1.7, '#6e9c84'),
  },
  {
    caption: 'Miriam cu tamburina și femeile, la Marea Roșie · Exod 15:20',
    svg:
      sky('s3', '#ffe2c2', '#bfe0ec') +
      sun(220, 230, 60, '#f6b866') +
      `<path d="M0 520 L1200 520 L1200 800 L0 800Z" fill="#8fc3d6"/><path d="M0 560 Q150 540 300 560 T600 560 T900 560 T1200 560" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5"/><path d="M0 620 Q150 600 300 620 T600 620 T900 620 T1200 620" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="5"/>` +
      `<path d="M0 800 L0 690 Q300 650 600 700 T1200 690 L1200 800Z" fill="#dcc79b"/>` +
      person(420, 720, 1.5, '#b7777a', { hat: 'veil', hatColor: '#f4efe4' }) +
      arm(396, 540, 360, 440, 1.5, '#b7777a') + tambourine(352, 408, 1.2) + arm(444, 540, 480, 600, 1.5, '#b7777a') +
      person(630, 730, 1.9, '#6b87a8', { hat: 'veil', hatColor: '#f7e7b4' }) +
      arm(600, 490, 560, 360, 1.9, '#6b87a8') + tambourine(552, 322, 1.5) + arm(660, 490, 700, 560, 1.9, '#6b87a8') +
      person(850, 720, 1.5, '#6e9c84', { hat: 'veil', hatColor: '#f4efe4' }) +
      arm(826, 540, 880, 450, 1.5, '#6e9c84') + tambourine(890, 418, 1.2) + arm(874, 540, 820, 610, 1.5, '#6e9c84'),
  },
  {
    caption: 'Asaf, Heman și Iedutun, cântăreții lui David · 1 Cronici 25:1',
    svg:
      sky('s4', '#2f3b66', '#7d86b3') +
      stars([[120, 90], [260, 160], [420, 70], [560, 140], [760, 80], [900, 170], [1040, 100], [1130, 220], [180, 260], [980, 300]]) +
      `<circle cx="960" cy="170" r="52" fill="#f8f1d4"/><circle cx="982" cy="158" r="48" fill="#4b5784"/>` +
      hills('#4d5a85', '#3f4a73', '#323c60') +
      person(330, 720, 1.7, '#c9a24d', { hat: 'turban' }) + cymbals(330, 540, 1.6) +
      arm(306, 500, 318, 545, 1.7, '#c9a24d') + arm(354, 500, 342, 545, 1.7, '#c9a24d') +
      person(600, 720, 1.7, '#9bb1d6', { hat: 'turban' }) + harp(632, 668, 1.4) +
      arm(576, 500, 640, 530, 1.7, '#9bb1d6') + arm(624, 500, 690, 570, 1.7, '#9bb1d6') +
      person(870, 720, 1.7, '#d79a9c', { hat: 'turban' }) + lyre(930, 668, 1.5) +
      arm(846, 500, 905, 570, 1.7, '#d79a9c') + arm(894, 500, 955, 540, 1.7, '#d79a9c'),
  },
  {
    caption: 'Preoții cu trâmbițe laudă pe Domnul · 2 Cronici 5:12-13',
    svg:
      sky('s5', '#fbe8b8', '#e6f0f2') +
      sun(600, 230, 90, '#f4c860') +
      [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<line x1="600" y1="230" x2="${600 + 800 * Math.cos(Math.PI * (0.05 + i * 0.1))}" y2="${230 + 800 * Math.sin(Math.PI * (0.05 + i * 0.1))}" stroke="#f9deaa" stroke-opacity=".35" stroke-width="30"/>`).join('') +
      hills('#e0d6b6', '#d3c79f', '#c4b88a') +
      [220, 420, 780, 980].map((x, i) => person(x, 730, 1.6, ['#6b87a8', '#b7777a', '#6e9c84', '#c9a24d'][i], { hat: 'turban' }) + trumpet(x + (i < 2 ? 22 : -22), 520, 1.4, i < 2 ? 18 : -18) + arm(x - 24, 520, x + (i < 2 ? 22 : -22), 520, 1.6, ['#6b87a8', '#b7777a', '#6e9c84', '#c9a24d'][i]) + arm(x + 24, 520, x + (i < 2 ? 22 : -22), 524, 1.6, ['#6b87a8', '#b7777a', '#6e9c84', '#c9a24d'][i])).join(''),
  },
  {
    caption: 'Iubal, tatăl celor ce cântă din harfă și din flaut · Geneza 4:21',
    svg:
      sky('s6', '#f9cfa0', '#d5e2ea') +
      sun(300, 300, 80, '#f08a5d') +
      `<path d="M0 800 L0 640 Q300 590 600 650 T1200 630 L1200 800Z" fill="#e0c18c"/><path d="M0 800 L0 720 Q400 680 800 725 T1200 710 L1200 800Z" fill="#cfa970"/>` +
      `<path d="M820 640 L960 430 L1100 640Z" fill="#8a6b4f"/><path d="M960 430 L930 640 L990 640Z" fill="#5b4a3a" opacity=".5"/>` +
      person(470, 710, 1.7, '#9a6b4b', { hat: 'cap', hatColor: '#e6dcc4' }) + flute(540, 480, 1.5) +
      arm(445, 540, 520, 500, 1.7, '#9a6b4b') + arm(495, 540, 560, 468, 1.7, '#9a6b4b') +
      person(700, 715, 1.5, '#6b87a8', { sit: true, hat: 'cap', hatColor: '#e6dcc4' }) + harp(735, 670, 1.3) +
      arm(678, 575, 745, 560, 1.5, '#6b87a8') + arm(722, 575, 790, 600, 1.5, '#6b87a8'),
  },
  {
    caption: 'David dansează și laudă înaintea chivotului · 2 Samuel 6:14',
    svg:
      sky('s7', '#f5e5c3', '#dfeaf0') +
      sun(190, 220, 55, '#f4b860') +
      hills('#d9d2b8', '#cdc5a6', '#bfb78f') +
      `<rect x="880" y="590" width="190" height="90" rx="6" fill="#d8b24a" stroke="#a9763a" stroke-width="6"/><rect x="900" y="560" width="150" height="30" fill="#e6c25c" stroke="#a9763a" stroke-width="5"/><path d="M930 560 Q950 505 985 540 Q1000 505 1030 560Z" fill="#e6c25c"/>` +
      person(380, 715, 1.6, '#c9a24d', { hat: 'turban' }) + cymbals(380, 540, 1.5) +
      arm(356, 500, 368, 545, 1.6, '#c9a24d') + arm(404, 500, 392, 545, 1.6, '#c9a24d') +
      person(640, 725, 1.9, '#b7777a', { hat: 'cap', hatColor: '#d8b24a' }) + lyre(700, 650, 1.5) +
      arm(612, 470, 690, 520, 1.9, '#b7777a') + arm(668, 470, 730, 500, 1.9, '#b7777a'),
  },
];
