import type { ScoreNote } from './score';

export interface MidiScore { title: string; notes: ScoreNote[]; tempo: number; totalBeats: number; measures: number; }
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
    else { const start=active.get(k); if (start) { const beat=start.tick/division, duration=Math.max(0.0625,(e.tick-start.tick)/division); notes.push({midi:e.key,start:beat,duration,part:e.track,staff:1,measure:Math.floor(beat/4)+1}); active.delete(k); } }
  }
  for (const [k,s] of active) { const key=Number(k.split(':')[2]), beat=s.tick/division; notes.push({midi:key,start:beat,duration:Math.max(0.0625,(maxTick-s.tick)/division),part:0,staff:1,measure:Math.floor(beat/4)+1}); }
  notes.sort((a,b)=>a.start-b.start||a.midi-b.midi);
  if (!notes.length) throw new Error('Fișierul MIDI nu conține note.');
  if (notes.length > MAX_NOTES) throw new Error(`Fișierul MIDI are prea multe note (${notes.length}; cel mult ${MAX_NOTES}).`);
  const totalBeats=notes.reduce((m,n)=>Math.max(m,n.start+n.duration),0);
  return {title,notes,tempo:60000000/usPerQuarter,totalBeats,measures:Math.max(1,Math.ceil(totalBeats/4))};
}

const STEPS=['C','C','D','D','E','F','F','G','G','A','A','B'];
const NATURAL=[0,2,4,5,7,9,11];
/** Builds a minimal one-staff MusicXML document for rendering and practice. */
export function midiScoreToMusicXml(score: MidiScore): string {
  const grouped=new Map<number,ScoreNote[]>(); for(const n of score.notes){const b=Math.round(n.start*4)/4;(grouped.get(b)??(grouped.set(b,[]),grouped.get(b)!)).push(n);}
  const measures:string[]=[]; const count=Math.max(1,score.measures);
  for(let m=0;m<count;m++){
    const start=m*4, points=[...grouped.keys()].filter(b=>b>=start&&b<start+4).sort((a,b)=>a-b); let body='';
    for(let i=0;i<points.length;i++){const beat=points[i], ns=grouped.get(beat)!, next=points[i+1]??start+4, dur=Math.max(.25,Math.min(4,Math.round((next-beat)*4)/4));
      ns.forEach((n,j)=>{const oct=Math.floor(n.midi/12)-1, pc=((n.midi%12)+12)%12, step=STEPS[pc], alter=pc===1||pc===3||pc===6||pc===8||pc===10?1:0; body+=`<note>${j?'<chord/>':''}<pitch><step>${step}</step>${alter?'<alter>1</alter>':''}<octave>${oct}</octave></pitch><duration>${Math.round(dur*4)}</duration><voice>1</voice><type>${dur>=4?'whole':dur>=2?'half':dur>=1?'quarter':'eighth'}</type><staff>1</staff></note>`;});
    }
    measures.push(`<measure number="${m+1}">${m===0?`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(score.tempo)}</per-minute></metronome></direction-type><sound tempo="${Math.round(score.tempo)}"/></direction>`:''}${m===0?'<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>1</staves><clef><sign>G</sign><line>2</line></clef></attributes>':''}${body}</measure>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>${score.title.replace(/[<&>]/g,'')}</work-title></work><part-list><score-part id="P1"><part-name>MIDI</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`;
}
