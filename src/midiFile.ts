import type { ScoreNote } from './score';

export interface MidiScore { title: string; notes: ScoreNote[]; tempo: number; totalBeats: number; measures: number; time: [number, number]; }
/** A bigger file would make the page freeze while it is turned into a score. */
export const MAX_NOTES = 20000;
const text = (b: Uint8Array, s: number, n: number) => String.fromCharCode(...b.subarray(s, s + n));

/** Reads Standard MIDI Files (format 0/1) into note events measured in quarter beats. */
export function parseMidiFile(bytes: Uint8Array, fallbackTitle = 'MIDI importat'): MidiScore {
  let p = 0;
  const u16 = () => { const v = (bytes[p] << 8) | bytes[p + 1]; p += 2; return v; };
  const u32 = () => { const v = bytes[p] * 0x1000000 + (bytes[p + 1] << 16) + (bytes[p + 2] << 8) + bytes[p + 3]; p += 4; return v; };
  const vlq = (end: number) => { let v = 0, c; do { if (p >= end) throw new Error('trunchiat'); c = bytes[p++]; v = (v << 7) | (c & 127); } while (c & 128); return v; };
  if (text(bytes, p, 4) !== 'MThd') throw new Error('Header MIDI invalid.'); p += 4;
  const headerLen = u32(); if (headerLen < 6 || p + headerLen > bytes.length) throw new Error('Header MIDI invalid.');
  const format = u16(), trackCount = u16(), division = u16(); p += headerLen - 6;
  if (format > 1 || !trackCount) throw new Error('Sunt acceptate fișiere MIDI standard tip 0 sau 1.');
  if (division & 0x8000 || !division) throw new Error('MIDI cu SMPTE time division nu este suportat.');
  const events: { tick:number; track:number; ch:number; key:number; on:boolean; vel:number }[] = [];
  let title = fallbackTitle, usPerQuarter = 500000, maxTick = 0;
  let time: [number, number] | null = null;
  for (let tr = 0; tr < trackCount; tr++) {
    if (text(bytes, p, 4) !== 'MTrk') throw new Error('Pista MIDI invalidă.'); p += 4;
    const len = u32(), end = p + len; if (end > bytes.length) throw new Error('Pista MIDI trunchiată.');
    let tick = 0, running = 0;
    while (p < end) {
      tick += vlq(end); if (p >= end) break;
      let status = bytes[p++];
      if (status < 0x80) { if (!running) throw new Error('Eveniment MIDI invalid.'); p--; status = running; }
      else if (status < 0xf0) running = status;
      const kind = status & 0xf0, ch = status & 15;
      if (status === 0xff) {
        running = 0; const type = bytes[p++], n = vlq(end); if (p + n > end) throw new Error('Eveniment MIDI trunchiat.');
        if (type === 3 && title === fallbackTitle) title = text(bytes, p, n) || title;
        if (type === 0x58 && n >= 2 && !time && bytes[p] >= 1 && bytes[p] <= 32 && bytes[p + 1] <= 4) time = [bytes[p], 2 ** bytes[p + 1]];
        if (type === 0x51 && n === 3) usPerQuarter = (bytes[p] << 16) | (bytes[p + 1] << 8) | bytes[p + 2];
        p += n; if (type === 0x2f) { p = end; break; } continue;
      }
      if (status === 0xf0 || status === 0xf7) { running = 0; p += vlq(end); continue; }
      const a = bytes[p++]; const b = kind === 0xc0 || kind === 0xd0 ? 0 : bytes[p++];
      if ((kind === 0x90 || kind === 0x80) && ch !== 9) events.push({tick,track:tr,ch,key:a,on:kind===0x90&&b>0,vel:b});
      maxTick = Math.max(maxTick,tick);
    }
    p = end;
  }
  const active = new Map<string,{tick:number; vel:number}>(), notes: ScoreNote[] = [];
  for (const e of events) {
    const k = `${e.track}:${e.ch}:${e.key}`;
    if (e.on) { if (!active.has(k)) active.set(k,{tick:e.tick,vel:e.vel}); }
    else { const start=active.get(k); if (start) { const beat=start.tick/division, duration=Math.max(0.0625,(e.tick-start.tick)/division); notes.push({midi:e.key,start:beat,duration,part:e.track,staff:1,measure:0}); active.delete(k); } }
  }
  for (const [k,s] of active) { const key=Number(k.split(':')[2]), beat=s.tick/division; notes.push({midi:key,start:beat,duration:Math.max(0.0625,(maxTick-s.tick)/division),part:0,staff:1,measure:0}); }
  const sig = time ?? [4, 4], barBeats = (sig[0] * 4) / sig[1];
  for (const n of notes) n.measure = Math.floor(n.start / barBeats) + 1;
  notes.sort((a,b)=>a.start-b.start||a.midi-b.midi);
  if (!notes.length) throw new Error('Fișierul MIDI nu conține note.');
  if (notes.length > MAX_NOTES) throw new Error(`Fișierul MIDI are prea multe note (${notes.length}; cel mult ${MAX_NOTES}).`);
  const totalBeats=notes.reduce((m,n)=>Math.max(m,n.start+n.duration),0);
  return {title,notes,tempo:60000000/usPerQuarter,totalBeats,measures:Math.max(1,Math.ceil(totalBeats/barBeats)),time:sig};
}

const STEPS=['C','C','D','D','E','F','F','G','G','A','A','B'];

/** The lengths one written note can have, in beats; anything else is several of them tied. */
const VALUES: [number, string, boolean][] = [[4,'whole',false],[3,'half',true],[2,'half',false],[1.5,'quarter',true],[1,'quarter',false],[0.75,'eighth',true],[0.5,'eighth',false],[0.25,'16th',false]];
const grid = (beats: number) => Math.round(beats * 4) / 4;

/** A stretch of the score: notes struck together, or a rest when there are none. Beats. */
interface Span { start: number; end: number; midis: number[]; }

/**
 * The notes as a line of chords and rests without gaps. A note released a little before the next one is played legato
 * and lasts up to it; a longer silence stays a rest.
 */
function spans(score: MidiScore, total: number): Span[] {
  const grouped = new Map<number, ScoreNote[]>();
  for (const n of score.notes) { const at = grid(n.start); (grouped.get(at) ?? grouped.set(at, []).get(at)!).push(n); }
  const onsets = [...grouped.keys()].sort((a, b) => a - b);
  const out: Span[] = [];
  let done = 0;
  onsets.forEach((start, i) => {
    if (start > done) out.push({ start: done, end: start, midis: [] });
    const notes = grouped.get(start)!;
    const next = onsets[i + 1] ?? total;
    const raw = Math.max(...notes.map((n) => n.duration));
    const room = next - start;
    const end = room - raw >= Math.min(0.5, room / 2) ? Math.min(next, start + Math.max(0.25, grid(raw))) : next;
    out.push({ start, end, midis: [...new Set(notes.map((n) => n.midi))].sort((a, b) => a - b) });
    done = end;
  });
  if (total > done) out.push({ start: done, end: total, midis: [] });
  return out;
}

/** Builds a minimal one-staff MusicXML document for rendering and practice. */
export function midiScoreToMusicXml(score: MidiScore): string {
  const [beats, unit] = score.time, barBeats = (beats * 4) / unit;
  const count = Math.max(1, score.measures);
  const bodies: string[] = Array.from({ length: count }, () => '');

  for (const span of spans(score, count * barBeats)) {
    // cut at the bar lines, then into lengths that can be written; the parts of a note are tied
    const parts: { bar: number; value: (typeof VALUES)[number] }[] = [];
    for (let at = span.start; at < span.end - 1e-9; ) {
      const bar = Math.min(count - 1, Math.floor(at / barBeats + 1e-9));
      const room = Math.min(span.end, (bar + 1) * barBeats) - at;
      const value = VALUES.find((v) => v[0] <= room + 1e-9);
      if (!value) break;
      parts.push({ bar, value });
      at += value[0];
    }
    parts.forEach(({ bar, value: [length, type, dot] }, k) => {
      const tail = `<voice>1</voice><type>${type}</type>${dot ? '<dot/>' : ''}<staff>1</staff>`;
      const duration = `<duration>${length * 4}</duration>`;
      if (!span.midis.length) { bodies[bar] += `<note><rest/>${duration}${tail}</note>`; return; }
      const ties = [k > 0 ? 'stop' : '', k < parts.length - 1 ? 'start' : ''].filter(Boolean);
      const tie = ties.map((t) => `<tie type="${t}"/>`).join('');
      const tied = ties.length ? `<notations>${ties.map((t) => `<tied type="${t}"/>`).join('')}</notations>` : '';
      span.midis.forEach((midi, j) => {
        const pc = ((midi % 12) + 12) % 12, alter = [1, 3, 6, 8, 10].includes(pc) ? '<alter>1</alter>' : '';
        bodies[bar] += `<note>${j ? '<chord/>' : ''}<pitch><step>${STEPS[pc]}</step>${alter}<octave>${Math.floor(midi / 12) - 1}</octave></pitch>${duration}${tie}${tail}${tied}</note>`;
      });
    });
  }

  const tempo = Math.round(score.tempo);
  const head =
    `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${tempo}</per-minute></metronome></direction-type><sound tempo="${tempo}"/></direction>` +
    `<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>${beats}</beats><beat-type>${unit}</beat-type></time><staves>1</staves><clef><sign>G</sign><line>2</line></clef></attributes>`;
  const measures = bodies.map((body, m) => `<measure number="${m + 1}">${m === 0 ? head : ''}${body}</measure>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>${score.title.replace(/[<&>]/g,'')}</work-title></work><part-list><score-part id="P1"><part-name>MIDI</part-name></score-part></part-list><part id="P1">${measures}</part></score-partwise>`;
}
