/**
 * MusicXML to a flat list of notes. Time is measured in quarter-note beats from the
 * start of the piece, so tempo and playing speed are applied later, not baked in.
 * Repeats and D.C./D.S. jumps are not expanded: the notes are read in written order.
 */
import { strFromU8, unzipSync } from 'fflate';

export interface ScoreNote {
  midi: number;
  /** Start in quarter-note beats from the beginning. */
  start: number;
  /** Length in quarter-note beats (tied notes are merged into one). */
  duration: number;
  part: number;
  /** Staff within the part; a piano part has 1 (right hand) and 2 (left hand). */
  staff: number;
  /** Measure number as printed on the score (the measure's number attribute, or its position). */
  measure: number;
  /** The learner circled this note. */
  circled?: boolean;
  /** The learner put a vertical line over this note. */
  lined?: boolean;
  /** A natural sign asked for on a note that needs none. */
  natural?: boolean;
}

export interface Score {
  title: string;
  notes: ScoreNote[];
  /** Quarter notes per minute, from the first tempo mark (100 if there is none). */
  tempo: number;
  totalBeats: number;
  measures: number;
  /** Quarter-note beats in one measure, from the first time signature (4 if unknown). */
  beatsPerBar: number;
}

export class ScoreError extends Error {}

/** The measure numbers that have notes, in order. */
export function measureNumbers(score: Score): number[] {
  return [...new Set(score.notes.map((n) => n.measure))].sort((a, b) => a - b);
}

/**
 * Only a passage of the piece, measures `from` to `to` (as numbered on the score), starting at beat 0 so it is practised
 * like a piece of its own. The passage starts at its first note, so a rest before it is not counted.
 */
export function sliceMeasures(score: Score, from: number, to: number): Score {
  const notes = score.notes.filter((n) => n.measure >= from && n.measure <= to);
  if (notes.length === 0) return score;
  const origin = Math.min(...notes.map((n) => n.start));
  const shifted = notes.map((n) => ({ ...n, start: n.start - origin }));
  const totalBeats = Math.max(...shifted.map((n) => n.start + n.duration));
  return { ...score, notes: shifted, totalBeats, measures: new Set(notes.map((n) => n.measure)).size };
}

const STEP_SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const kids = (el: Element, name: string) => Array.from(el.children).filter((c) => c.localName === name);
const kid = (el: Element, name: string) => kids(el, name)[0];
const num = (el: Element, name: string): number => {
  const t = kid(el, name)?.textContent;
  return t === undefined || t.trim() === '' ? NaN : Number(t);
};

/**
 * Get the MusicXML text from an uploaded file's bytes. A compressed .mxl is a zip whose
 * META-INF/container.xml names the score file; a plain .musicxml / .xml is the text itself.
 */
export function extractXml(bytes: Uint8Array, filename: string): string {
  if (!/\.mxl$/i.test(filename)) return strFromU8(bytes);
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new ScoreError('Fișierul .mxl nu poate fi deschis (arhivă coruptă?).');
  }
  const container = files['META-INF/container.xml'];
  let path: string | null | undefined;
  if (container) {
    const doc = new DOMParser().parseFromString(strFromU8(container), 'application/xml');
    path = doc.getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
  }
  // fall back to the first xml file that is not metadata
  path ??= Object.keys(files).find((n) => /\.(xml|musicxml)$/i.test(n) && !n.startsWith('META-INF/'));
  const data = path ? files[path] : undefined;
  if (!data) throw new ScoreError('Nu am găsit partitura în arhiva .mxl.');
  return strFromU8(data);
}

export function parseMusicXml(xml: string, fallbackTitle = 'Partitură'): Score {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new ScoreError('Fișierul nu este un MusicXML valid.');
  }
  const root = doc.documentElement;
  if (root.localName === 'score-timewise') {
    throw new ScoreError('Formatul „score-timewise” nu este suportat. Exportă din nou ca MusicXML standard.');
  }
  if (root.localName !== 'score-partwise') throw new ScoreError('Fișierul nu este o partitură MusicXML.');

  const notes: ScoreNote[] = [];
  let tempo: number | null = null;
  let totalBeats = 0;
  let measureCount = 0;
  let beatsPerBar: number | null = null;

  kids(root, 'part').forEach((part, partIndex) => {
    let divisions = 1;
    let measureStart = 0;
    let measures = 0;
    const openTies = new Map<string, ScoreNote>();

    for (const measure of kids(part, 'measure')) {
      measures++;
      const printed = measure.getAttribute('number') ?? '';
      const measureNo = /^\d+$/.test(printed) ? Number(printed) : measures;
      let pos = 0; // beats since the start of this measure
      let maxPos = 0;
      let lastStart = 0; // start of the previous note, where a chord note lands

      for (const el of Array.from(measure.children)) {
        switch (el.localName) {
          case 'attributes': {
            const d = num(el, 'divisions');
            if (d > 0) divisions = d;
            const time = kid(el, 'time');
            if (time && beatsPerBar === null) {
              const beats = num(time, 'beats');
              const unit = num(time, 'beat-type');
              if (beats > 0 && unit > 0) beatsPerBar = (beats * 4) / unit; // 6/8 is 3 quarter beats
            }
            break;
          }
          case 'direction':
          case 'sound': {
            const sounds = el.localName === 'sound' ? [el] : Array.from(el.getElementsByTagName('sound'));
            for (const s of sounds) {
              const t = Number(s.getAttribute('tempo'));
              if (tempo === null && t > 0) tempo = t;
            }
            break;
          }
          case 'backup':
            pos -= num(el, 'duration') / divisions;
            break;
          case 'forward':
            pos += num(el, 'duration') / divisions;
            maxPos = Math.max(maxPos, pos);
            break;
          case 'note': {
            if (kid(el, 'grace') || kid(el, 'cue')) break; // no time of their own
            const isChord = !!kid(el, 'chord');
            const duration = num(el, 'duration') / divisions;
            if (!(duration >= 0)) break;
            const start = isChord ? lastStart : pos;
            if (!isChord) {
              lastStart = pos;
              pos += duration;
              maxPos = Math.max(maxPos, pos);
            }
            const pitch = kid(el, 'pitch');
            if (!pitch) break; // rest or unpitched
            const step = STEP_SEMITONES[kid(pitch, 'step')?.textContent?.trim() ?? ''];
            const octave = num(pitch, 'octave');
            if (step === undefined || Number.isNaN(octave)) break;
            const alter = num(pitch, 'alter');
            const midi = 12 * (octave + 1) + step + (Number.isNaN(alter) ? 0 : Math.round(alter));
            const staff = num(el, 'staff') || 1;
            const ties = new Set(kids(el, 'tie').map((t) => t.getAttribute('type')));
            const key = `${staff}:${midi}`;
            const absStart = measureStart + start;

            const open = openTies.get(key);
            if (ties.has('stop') && open) {
              open.duration = absStart + duration - open.start;
              if (!ties.has('start')) openTies.delete(key);
            } else {
              const note: ScoreNote = { midi, start: absStart, duration, part: partIndex, staff, measure: measureNo };
              const signs = Array.from(el.getElementsByTagName('other-technical'), (t) => t.textContent);
              if (signs.includes('circle')) note.circled = true;
              if (signs.includes('line')) note.lined = true;
              if (signs.includes('natural')) note.natural = true;
              notes.push(note);
              if (ties.has('start')) openTies.set(key, note);
            }
            break;
          }
        }
      }
      measureStart += maxPos;
    }
    totalBeats = Math.max(totalBeats, measureStart);
    measureCount = Math.max(measureCount, measures);
  });

  // two voices in unison are one key: a note that sounds wholly inside another of the same pitch is not struck again
  const same = new Map<string, ScoreNote[]>();
  for (const n of notes) {
    const key = `${n.part}:${n.staff}:${n.midi}`;
    same.set(key, [...(same.get(key) ?? []), n]);
  }
  const inside = (n: ScoreNote, o: ScoreNote) => o !== n && o.duration > n.duration - 1e-6 && (o.duration > n.duration + 1e-6 || notes.indexOf(o) < notes.indexOf(n)) && o.start <= n.start + 1e-6 && o.start + o.duration >= n.start + n.duration - 1e-6;
  const struck = notes.filter((n) => {
    const keeper = same.get(`${n.part}:${n.staff}:${n.midi}`)!.find((o) => inside(n, o));
    // the signs put on either of two notes written on one head stay with the one that is kept
    if (keeper && keeper.start === n.start) for (const sign of ['circled', 'lined', 'natural'] as const) if (n[sign]) keeper[sign] = true;
    return !keeper;
  });
  struck.sort((a, b) => a.start - b.start || a.midi - b.midi);
  const title =
    doc.getElementsByTagName('work-title')[0]?.textContent?.trim() ||
    doc.getElementsByTagName('movement-title')[0]?.textContent?.trim() ||
    fallbackTitle;
  return { title, notes: struck, tempo: tempo ?? 100, totalBeats, measures: measureCount, beatsPerBar: beatsPerBar ?? 4 };
}
