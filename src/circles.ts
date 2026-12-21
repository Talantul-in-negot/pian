import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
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
function oval(parts: SVGGraphicsElement[], className: string, color: string, pad: number): void {
  const parent = parts[0]?.parentNode;
  if (!parent) return;
  const boxes = parts.map((p) => p.getBBox()).filter((b) => b.width > 0 || b.height > 0);
  if (boxes.length === 0) return;
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  const oval = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
  oval.setAttribute('class', className);
  oval.setAttribute('cx', String((left + right) / 2));
  oval.setAttribute('cy', String((top + bottom) / 2));
  // an ellipse has to be wider than its contents to clear their corners
  oval.setAttribute('rx', String(((right - left) / 2) * 1.25 + pad));
  oval.setAttribute('ry', String(((bottom - top) / 2) * 1.12 + pad));
  oval.setAttribute('fill', 'none');
  oval.setAttribute('stroke', color);
  oval.setAttribute('stroke-width', '1.6');
  parent.appendChild(oval);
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
    for (const group of joinNeighbours(drawn)) oval(group.flatMap((n) => [n.head.el, ...n.head.rest]), CLASS, '#c0392b', 2.5);
  }
  if (blue) for (const head of heads) if (hitKey(head) === hitKey(selected!)) oval([head.el], 'note-selected', '#1f6feb', 3);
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
