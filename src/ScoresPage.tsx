import { useMemo, useRef, useState } from 'react';
import { SAMPLE_XML } from './sample';
import { PracticeArea } from './PracticeArea';
import { robotReact } from './robot';
import { extractXml, parseMusicXml, ScoreError } from './score';
import { loadScores, saveScores, type ScoreRecord } from './scoreStore';
import { ScoreView } from './ScoreView';
import { midiScoreToMusicXml, parseMidiFile } from './midiFile';
import type { MidiApi } from './useMidi';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function ScoresPage({ midi }: { midi: MidiApi }) {
  const [scores, setScores] = useState<ScoreRecord[]>(() => loadScores());
  const [selectedId, setSelectedId] = useState<string | null>(() => loadScores()[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [practiceFor, setPracticeFor] = useState<string | null>(null);
  const [beat, setBeat] = useState<number | null>(null);

  const selected = scores.find((s) => s.id === selectedId) ?? null;
  const summary = useMemo(() => {
    if (!selected) return null;
    try {
      return parseMusicXml(selected.xml, selected.title);
    } catch {
      return null;
    }
  }, [selected]);

  function add(xml: string, fallbackTitle: string): boolean {
    const score = parseMusicXml(xml, fallbackTitle);
    if (score.notes.length === 0) throw new ScoreError('Nu am găsit nicio notă în partitură.');
    const record: ScoreRecord = {
      id: crypto.randomUUID(),
      title: score.title,
      xml,
      noteCount: score.notes.length,
      addedAt: Date.now(),
    };
    const next = [record, ...scores];
    if (!saveScores(next)) {
      setError('Nu mai este loc în browser pentru partituri. Șterge una veche și încearcă din nou.');
      return false;
    }
    setScores(next);
    setSelectedId(record.id);
    return true;
  }

  async function onFiles(files: FileList | null) {
    if (!files) return;
    setError(null);
    const problems: string[] = [];
    for (const file of Array.from(files)) {
      try {
        if (file.size > MAX_FILE_BYTES) throw new ScoreError('Fișierul este prea mare (peste 5 MB).');
        const bytes = new Uint8Array(await file.arrayBuffer());
        const xml = /\.midi?$/i.test(file.name)
          ? midiScoreToMusicXml(parseMidiFile(bytes, file.name.replace(/\.[^.]+$/, '')))
          : extractXml(bytes, file.name);
        if (!add(xml, file.name.replace(/\.[^.]+$/, ''))) return;
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof ScoreError ? e.message : 'nu am putut citi fișierul.'}`);
      }
    }
    if (problems.length) setError(problems.join(' '));
    if (fileInput.current) fileInput.current.value = '';
  }

  function remove(id: string) {
    const record = scores.find((s) => s.id === id);
    if (!record || !window.confirm(`Ștergi partitura „${record.title}”?`)) return;
    const next = scores.filter((s) => s.id !== id);
    saveScores(next);
    setScores(next);
    if (selectedId === id) setSelectedId(next[0]?.id ?? null);
  }

  return (
    <>
      <p className="lead">
        Încarcă partituri în format <b>MusicXML</b> (.musicxml, .xml, .mxl) sau fișiere <b>MIDI</b> (.mid, .midi).
        MIDI-ul este transformat într-o partitură simplă, cu o singură portativă. Rămân salvate doar în acest browser.
      </p>

      <div className="actions">
        <label className="primary file-btn">
          Încarcă partitură
          <input
            ref={fileInput}
            type="file"
            accept=".musicxml,.xml,.mxl,.mid,.midi"
            multiple
            onChange={(e) => void onFiles(e.target.files)}
          />
        </label>
        <button className="secondary" onClick={() => add(BONNIE_XML, 'My Bonnie Lies over the Ocean')}>
          Adaugă „My Bonnie”
        </button>
        <button className="secondary" onClick={() => add(SAMPLE_XML, 'Exemplu')}>
          Adaugă un exemplu
        </button>
      </div>

      {error && (
        <p className="msg error" role="alert">
          {error}
        </p>
      )}

      {scores.length === 0 ? (
        <p className="msg">Nicio partitură încă. Încarcă un fișier sau adaugă exemplul ca să vezi cum arată.</p>
      ) : (
        <ul className="score-list">
          {scores.map((s) => (
            <li key={s.id} className={s.id === selectedId ? 'active' : ''}>
              <button className="score-pick" onClick={() => setSelectedId(s.id)} aria-current={s.id === selectedId}>
                <span className="score-title">{s.title}</span>
                <span className="score-meta">{plural(s.noteCount, 'notă', 'note')}</span>
              </button>
              <button className="link-danger" onClick={() => remove(s.id)} aria-label={`Șterge ${s.title}`}>
                Șterge
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <section>
          {summary && (
            <div className="score-head">
            <p className="score-info">
              {plural(summary.notes.length, 'notă', 'note')} · {plural(summary.measures, 'măsură', 'măsuri')} · tempo{' '}
              {Math.round(summary.tempo)} · mâna dreaptă {summary.notes.filter((n) => n.staff === 1).length}, mâna stângă{' '}
              {summary.notes.filter((n) => n.staff === 2).length}
            </p>
              <button
                className="secondary"
                aria-pressed={practiceFor === selected.id}
                onClick={() => setPracticeFor(practiceFor === selected.id ? null : selected.id)}
              >
                {practiceFor === selected.id ? 'Închide exersarea' : 'Exersează'}
              </button>
            </div>
          )}
          {summary && practiceFor === selected.id && (
            <PracticeArea key={selected.id} scoreKey={selected.id} score={summary} midi={midi} onBeat={setBeat} onResult={(r) => robotReact(r.percent)} />
          )}
          <ScoreView xml={selected.xml} highlightBeat={practiceFor === selected.id ? beat : null} />
        </section>
      )}
    </>
  );
}

const BONNIE_XML = makeBonnieXml();

/** Traditional melody in G with a simple broken-chord bass for the left hand. */
function makeBonnieXml(): string {
  type N = [string, number, number];
  const bars: N[][] = [
    [['G',4,1],['B',4,1],['D',5,1]], [['G',4,1],['A',4,1],['B',4,1]], [['A',4,1],['G',4,1],['E',4,1]],
    [['G',4,1],['A',4,1],['B',4,1]], [['G',4,1],['E',4,1],['D',4,1]], [['E',4,1],['D',4,1],['B',3,1]],
    [['G',4,1],['B',4,1],['D',5,1]], [['G',4,1],['A',4,1],['B',4,1]], [['A',4,1],['G',4,1],['E',4,1]],
    [['G',4,1],['A',4,1],['B',4,1]], [['G',4,1],['E',4,1],['D',4,1]], [['E',4,1],['D',4,1],['G',4,1]],
    [['D',4,1],['G',4,2]], [['B',4,1],['A',4,1],['G',4,1]], [['E',4,1],['G',4,1],['A',4,1]],
    [['B',4,1],['A',4,1],['G',4,1]], [['E',4,1],['G',4,1],['A',4,1]], [['B',4,1],['A',4,1],['G',4,1]],
    [['E',4,1],['D',4,1],['B',3,1]], [['E',4,1],['D',4,1],['G',4,1]],
  ];
  const harmony = ['G','C','G','D','G','D','G','C','G','D','G','G','D','G','C','G','C','G','D','G'];
  const triads: Record<string, [string,string,string]> = { G:['G','B','D'], C:['C','E','G'], D:['D','F','A'] };
  const pitch = (step:string, octave:number) => `<pitch><step>${step}</step><octave>${octave}</octave></pitch>`;
  const note = (step:string, octave:number, staff:number, chord=false) => `<note>${chord?'<chord/>':''}${pitch(step,octave)}<duration>2</duration><voice>${staff}</voice><type>quarter</type><staff>${staff}</staff></note>`;
  const measures = bars.map((bar,i) => {
    const melody = bar.map(([s,o])=>note(s,o,1)).join('');
    const [root,third,fifth]=triads[harmony[i]];
    const bass = [note(root,2,2),note(third,3,2,true),note(fifth,3,2,true),note(fifth,3,2),note(third,3,2,true),note(root,2,2)].join('');
    return `<measure number="${i+1}">${i===0?'<attributes><divisions>2</divisions><key><fifths>1</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>':''}${melody}<backup><duration>6</duration></backup>${bass}</measure>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>My Bonnie Lies over the Ocean</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures}</part></score-partwise>`;
}
