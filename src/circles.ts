import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import type { Arc } from './curriculum';
import type { ScoreNote } from './score';

const CLASS = 'note-circle';
/** The `midi` of a drawn rest. */
export const REST = -1;

/** A drawn note: which one it is, and the SVG element of its head. */
export interface Head extends NoteHit {
  el: SVGGraphicsElement;
  /** The stem and flag, when the note has them. */
  rest: SVGGraphicsElement[];
}

export interface NoteHit {
  beat: number;
  staff: number;
  midi: number;
}

export const hitKey = (n: NoteHit) => `${Math.round(n.beat * 1000)}:${n.staff}:${n.midi}`;

/** The heads of all the notes drawn; empty if the renderer cannot say. */
export function noteHeads(osmd: OpenSheetMusicDisplay): Head[] {
  const out: Head[] = [];
  try {
    for (const measure of osmd.GraphicSheet.MeasureList) {
      measure.forEach((staffMeasure, staffIndex) => {
        for (const entry of staffMeasure?.staffEntries ?? []) {
          for (const voice of entry.graphicalVoiceEntries) {
            for (const g of voice.notes) {
              const source = g.sourceNote;
              const beat = source.getAbsoluteTimestamp().RealValue * 4;
              if (source.isRest()) {
                try {
                  const el = (g as unknown as { getSVGGElement(): SVGGraphicsElement | undefined }).getSVGGElement();
                  if (el) out.push({ beat, staff: staffIndex + 1, midi: REST, el, rest: [] });
                } catch {
                  /* a rest that is not drawn */
                }
                continue;
              }
              const drawn = g as unknown as {
                getNoteheadSVGs(): SVGGraphicsElement[];
                getStemSVG?(): SVGGraphicsElement | undefined;
                getFlagSVG?(): SVGGraphicsElement | undefined;
                vfnoteIndex: number;
              };
              const heads = drawn.getNoteheadSVGs();
              const head = heads[drawn.vfnoteIndex] ?? heads[0];
              if (!head) continue;
              const rest: SVGGraphicsElement[] = [];
              for (const part of ['getStemSVG', 'getFlagSVG'] as const) {
                try {
                  const e = drawn[part]?.();
                  if (e) rest.push(e);
                } catch {
                  /* a note without one */
                }
              }
              out.push({ beat, staff: staffIndex + 1, midi: source.halfTone + 12, el: head, rest });
            }
          }
        }
      });
    }
  } catch {
    /* the drawn notes are a visual aid only; the score stays usable without them */
  }
  return out;
}

/** Draw an oval around the given elements together (a whole note: head, stem and flag); `className` tells the ovals apart. */
function oval(parts: SVGGraphicsElement[], className: string, color: string, pad: number, both = false): void {
  const parent = parts[0]?.parentNode;
  if (!parent) return;
  const boxes = parts.map((p) => p.getBBox()).filter((b) => b.width > 0 || b.height > 0);
  if (boxes.length === 0) return;
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  // a long section gets a loop with straight sides: an ellipse that long would run far past its ends
  const long = both || right - left > 2 * (bottom - top);
  const oval = document.createElementNS('http://www.w3.org/2000/svg', long ? 'rect' : 'ellipse');
  oval.setAttribute('class', className);
  if (long) {
    const around = pad + 5;
    oval.setAttribute('x', String(left - around));
    oval.setAttribute('y', String(top - around));
    oval.setAttribute('width', String(right - left + 2 * around));
    oval.setAttribute('height', String(bottom - top + 2 * around));
    oval.setAttribute('rx', String(Math.min(both ? 40 : 22, (bottom - top) / 2 + around)));
  } else {
    oval.setAttribute('cx', String((left + right) / 2));
    oval.setAttribute('cy', String((top + bottom) / 2));
    // an ellipse has to be wider than its contents to clear their corners
    oval.setAttribute('rx', String(((right - left) / 2) * 1.25 + pad));
    oval.setAttribute('ry', String(((bottom - top) / 2) * 1.12 + pad));
  }
  oval.setAttribute('fill', 'none');
  oval.setAttribute('stroke', color);
  oval.setAttribute('stroke-width', '1.6');
  parent.appendChild(oval);
}

/** A vertical line over each of the given notes, parallel to its stem. */
export function lineNotes(el: Element, osmd: OpenSheetMusicDisplay, notes: ScoreNote[]): void {
  if (notes.length === 0 || el.querySelector('.note-line')) return;
  const byKey = new Map(noteHeads(osmd).map((h) => [hitKey(h), h]));
  const texts = Array.from(el.querySelectorAll('text'), (t) => t.getBBox()).sort((a, b) => b.y - a.y);
  for (const n of notes) {
    const head = byKey.get(hitKey({ beat: n.start, staff: n.staff, midi: n.midi }));
    const parent = head?.el.parentNode;
    if (!head || !parent) continue;
    const box = head.el.getBBox();
    const x = box.x + box.width / 2;
    // it starts just above the note head and runs up beside the stem; it stops short of a number or word in its way
    const bottom = box.y - 6;
    let top = bottom - 34;
    for (const b of texts) if (x > b.x - 3 && x < b.x + b.width + 3 && b.y + b.height > top && b.y + b.height < bottom - 14) top = b.y + b.height + 2;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('class', 'note-line');
    line.setAttribute('x1', String(x));
    line.setAttribute('x2', String(x));
    line.setAttribute('y1', String(bottom));
    line.setAttribute('y2', String(top));
    line.setAttribute('stroke', '#c0392b');
    line.setAttribute('stroke-width', '3.5');
    line.setAttribute('stroke-linecap', 'round');
    parent.appendChild(line);
  }
}

/** A natural sign to the left of each of the given notes: the renderer prints none where the note needs none. */
export function naturalNotes(el: Element, osmd: OpenSheetMusicDisplay, notes: ScoreNote[]): void {
  if (notes.length === 0 || el.querySelector('.note-natural')) return;
  const byKey = new Map(noteHeads(osmd).map((h) => [hitKey(h), h]));
  for (const n of notes) {
    const head = byKey.get(hitKey({ beat: n.start, staff: n.staff, midi: n.midi }));
    const parent = head?.el.parentNode;
    if (!head || !parent) continue;
    const box = head.el.getBBox();
    const sign = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    sign.setAttribute('class', 'note-natural');
    sign.setAttribute('x', String(box.x - 3));
    sign.setAttribute('y', String(box.y + box.height / 2 + 7));
    sign.setAttribute('text-anchor', 'end');
    sign.setAttribute('font-size', '24');
    sign.setAttribute('font-weight', 'bold');
    sign.textContent = '\u266E';
    parent.appendChild(sign);
  }
}

/** Circle the given notes, and mark the one being edited. Does nothing where the rings are drawn already. */
export function circleNotes(el: Element, osmd: OpenSheetMusicDisplay, notes: ScoreNote[], selected?: NoteHit | null): void {
  const red = !el.querySelector(`.${CLASS}`) && notes.length > 0;
  const blue = !el.querySelector('.note-selected') && !!selected;
  if (!red && !blue) return;
  const heads = noteHeads(osmd);
  if (red) {
    const byKey = new Map(heads.map((h) => [hitKey(h), h]));
    const drawn = notes.flatMap((n) => {
      const head = byKey.get(hitKey({ beat: n.start, staff: n.staff, midi: n.midi }));
      return head ? [{ ...n, head, x: head.el.getBBox().x, y: head.el.getBBox().y }] : [];
    });
    for (const group of joinHands(joinNeighbours(drawn))) {
      const both = group.some((n) => n.staff !== group[0].staff);
      oval(group.flatMap((n) => [n.head.el, ...n.head.rest]), CLASS, '#c0392b', 2.5, both);
    }
  }
  if (blue) for (const head of heads) if (hitKey(head) === hitKey(selected!)) oval([head.el], 'note-selected', '#1f6feb', 3);
}

/** The arcs written in a piece's MusicXML by buildPieceXml. */
export function arcsIn(xml: string): Arc[] {
  const found = /<!--arcs:(.*?)-->/.exec(xml);
  try {
    return found ? (JSON.parse(found[1]) as Arc[]) : [];
  } catch {
    return [];
  }
}

/** A thin crescent from one point to another, bulging past `peak` (up when `dir` is -1, down when 1). */
function crescent(svg: SVGSVGElement, x1: number, y1: number, x2: number, y2: number, peak: number, dir: number): void {
  // the middle of a cubic is 1/8 of each end and 3/4 of the control height
  const c = (peak - 0.125 * (y1 + y2)) / 0.75;
  const inset = (x2 - x1) * 0.2;
  const curve = (cy: number) => `C ${x1 + inset} ${cy}, ${x2 - inset} ${cy}`;
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('class', 'note-arc');
  path.setAttribute('d', `M ${x1} ${y1} ${curve(c)}, ${x2} ${y2} C ${x2 - inset} ${c - dir * 3}, ${x1 + inset} ${c - dir * 3}, ${x1} ${y1} Z`);
  path.setAttribute('fill', '#000');
  path.setAttribute('stroke', '#000');
  path.setAttribute('stroke-width', '0.6');
  svg.appendChild(path);
}

/** Draw the arcs over (or under) everything between their two notes: heads, stems and beams. */
export function drawArcs(el: Element, osmd: OpenSheetMusicDisplay, arcs: Arc[]): void {
  if (arcs.length === 0 || el.querySelector('.note-arc')) return;
  const heads = noteHeads(osmd);
  const byKey = new Map(heads.map((h) => [hitKey(h), h]));
  const box = (h: Head) => {
    const all = [h.el, ...h.rest].map((p) => p.getBBox()).filter((b) => b.width > 0 || b.height > 0);
    return {
      head: h.el.getBBox(),
      top: Math.min(...all.map((b) => b.y)),
      bottom: Math.max(...all.map((b) => b.y + b.height)),
    };
  };
  for (const arc of arcs) {
    // a note made sharp or flat since the arc was written is still the one the arc belongs to
    const end = (beat: number, midi: number) =>
      byKey.get(hitKey({ beat, staff: arc.staff, midi })) ?? heads.find((h) => h.staff === arc.staff && Math.abs(h.beat - beat) < 1e-3 && h.midi !== REST && Math.abs(h.midi - midi) === 1);
    const a = end(arc.from, arc.fromMidi);
    const b = end(arc.to, arc.toMidi);
    const svg = a?.el.ownerSVGElement;
    if (!a || !b || !svg) continue;
    const dir = arc.above ? -1 : 1;
    const from = box(a);
    const to = box(b);
    const centre = (r: DOMRect) => r.x + r.width / 2;
    const edge = (n: ReturnType<typeof box>) => (arc.above ? n.top - 3 : n.bottom + 3);
    const further = (values: number[]) => (arc.above ? Math.min(...values) : Math.max(...values));
    const [x1, y1, x2, y2] = [centre(from.head), edge(from), centre(to.head), edge(to)];
    // the notes of this staff that stand in the arc's way, row by row
    const under = heads.filter((h) => h.midi !== REST && h.staff === arc.staff && h.beat >= arc.from - 1e-3 && h.beat <= arc.to + 1e-3).map(box);
    const peakOf = (row: ReturnType<typeof box>[], ends: number[]) => further([...ends, ...row.map(edge)]) + dir * (arc.to - arc.from >= 4 ? 18 : 7); // a long one clears the ties under it
    const sameRow = (n: ReturnType<typeof box>, y: number) => Math.abs(edge(n) - y) < 80;
    if (x2 > x1 && Math.abs(y2 - y1) < 80) {
      crescent(svg, x1, y1, x2, y2, peakOf(under, [y1, y2]), dir);
    } else {
      // the two notes are on different rows: half an arc at the end of one and half at the start of the other
      const first = under.filter((n) => sameRow(n, y1));
      const last = under.filter((n) => sameRow(n, y2));
      const right = Math.max(x1, ...first.map((n) => centre(n.head))) + 22;
      const left = Math.min(x2, ...last.map((n) => centre(n.head))) - 22;
      crescent(svg, x1, y1, right, y1, peakOf(first, [y1]), dir);
      crescent(svg, left, y2, x2, y2, peakOf(last, [y2]), dir);
    }
  }
}

/** Circle the key signature wherever it is drawn (the start of each row, both staves). */
export function circleKeys(el: Element, osmd: OpenSheetMusicDisplay): void {
  const svg = el.querySelector('svg');
  if (!svg || svg.querySelector('.key-circle')) return;
  interface Stave {
    getModifiers(): { getCategory(): string; getX(): number; getWidth(): number }[];
    getYForLine(line: number): number;
  }
  try {
    for (const measure of osmd.GraphicSheet.MeasureList) {
      for (const staffMeasure of measure) {
        const stave = (staffMeasure as unknown as { getVFStave?(): Stave } | undefined)?.getVFStave?.();
        for (const sign of stave?.getModifiers() ?? []) {
          if (sign.getCategory() !== 'keysignatures' || !(sign.getWidth() > 0)) continue;
          const top = stave!.getYForLine(0);
          const bottom = stave!.getYForLine(4);
          const ring = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
          ring.setAttribute('class', 'key-circle');
          ring.setAttribute('cx', String(sign.getX() + sign.getWidth() / 2));
          ring.setAttribute('cy', String((top + bottom) / 2));
          ring.setAttribute('rx', String(sign.getWidth() / 2 + 6));
          ring.setAttribute('ry', String((bottom - top) / 2 + 10));
          ring.setAttribute('fill', 'none');
          ring.setAttribute('stroke', '#c0392b');
          ring.setAttribute('stroke-width', '1.6');
          svg.appendChild(ring);
        }
      }
    }
  } catch {
    /* a visual aid only */
  }
}

/**
 * Circled notes that follow one another in a hand (or sound together) share one oval. A new row of the score
 * starts a new oval: the notes go back to the left, or far down.
 */
export function joinNeighbours<T extends { start: number; duration: number; staff: number; x: number; y: number }>(notes: T[]): T[][] {
  const groups: T[][] = [];
  for (const note of [...notes].sort((a, b) => a.staff - b.staff || a.start - b.start)) {
    const group = groups[groups.length - 1];
    const last = group?.[group.length - 1];
    const joins =
      !!last &&
      last.staff === note.staff &&
      note.start <= last.start + last.duration + 1e-3 &&
      note.x >= last.x - 5 &&
      Math.abs(note.y - last.y) < 80;
    if (joins) group.push(note);
    else groups.push([note]);
  }
  return groups;
}

/** A section circled in both hands (more than one beat, starting and ending together) gets one loop around the two. */
export function joinHands<T extends { start: number; duration: number; staff: number }>(groups: T[][]): T[][] {
  const span = (g: T[]) => {
    const from = Math.min(...g.map((n) => n.start));
    const to = Math.max(...g.map((n) => n.start + n.duration));
    return g.some((n) => n.start > from + 1e-3) ? `${from.toFixed(2)}:${to.toFixed(2)}` : null;
  };
  const out: T[][] = [];
  const waiting = new Map<string, T[]>();
  for (const group of groups) {
    const key = span(group);
    const partner = key ? waiting.get(key) : undefined;
    if (partner && partner[0].staff !== group[0].staff) {
      partner.push(...group);
      waiting.delete(key!);
      continue;
    }
    const own = [...group];
    out.push(own);
    if (key) waiting.set(key, own);
  }
  return out;
}

/**
 * Leave some eighths out of the automatic beams. The renderer has no setting for single notes, and drops a beam of
 * one note written in the file, so its beaming step is told these notes are spoken for.
 */
export function keepFlags(library: object, osmd: OpenSheetMusicDisplay, arcs: Arc[]): void {
  type Note = { sourceNote: { halfTone: number; getAbsoluteTimestamp(): { RealValue: number } } };
  interface Measure {
    rules: { keptFlags?: Set<string> };
    ParentStaff: { idInMusicSheet: number };
    staffEntries: { graphicalVoiceEntries: { notes: Note[]; vfStaveNote: unknown }[] }[];
  }
  type Beaming = { autoBeamNotes(this: Measure, spoken: unknown[]): void; keepsFlags?: boolean };
  const keys = arcs.flatMap((a) => (a.flags ?? []).map(([beat, midi]) => hitKey({ beat, staff: a.staff, midi })));
  (osmd.EngravingRules as unknown as Measure['rules']).keptFlags = new Set(keys);
  const proto = (library as { VexFlowMeasure?: { prototype: Beaming } }).VexFlowMeasure?.prototype;
  if (!proto?.autoBeamNotes || proto.keepsFlags) return;
  const beam = proto.autoBeamNotes;
  proto.keepsFlags = true;
  proto.autoBeamNotes = function (spoken) {
    const kept = this.rules.keptFlags;
    const staff = this.ParentStaff.idInMusicSheet + 1;
    const own = !kept?.size
      ? []
      : this.staffEntries
          .flatMap((e) => e.graphicalVoiceEntries)
          .filter((v) =>
            v.notes.some((n) => kept.has(hitKey({ beat: n.sourceNote.getAbsoluteTimestamp().RealValue * 4, staff, midi: n.sourceNote.halfTone + 12 }))),
          )
          .map((v) => v.vfStaveNote);
    beam.call(this, [...spoken, ...own]);
  };
}
