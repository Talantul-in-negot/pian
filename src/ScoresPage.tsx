import { useMemo, useRef, useState } from 'react';
import { SAMPLE_XML } from './sample';
import { PracticePanel } from './PracticePanel';
import { RhythmPanel } from './RhythmPanel';
import { extractXml, parseMusicXml, ScoreError } from './score';
import { loadScores, saveScores, type ScoreRecord } from './scoreStore';
import { ScoreView } from './ScoreView';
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
  const [mode, setMode] = useState<'wait' | 'tempo'>('wait');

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
        const xml = extractXml(new Uint8Array(await file.arrayBuffer()), file.name);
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
        Încarcă partituri în format <b>MusicXML</b> (.musicxml, .xml sau .mxl), exportate din MuseScore sau descărcate de pe
        internet. Rămân salvate doar în acest browser.
      </p>

      <div className="actions">
        <label className="primary file-btn">
          Încarcă partitură
          <input
            ref={fileInput}
            type="file"
            accept=".musicxml,.xml,.mxl"
            multiple
            onChange={(e) => void onFiles(e.target.files)}
          />
        </label>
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
            <>
              <div className="tabs" role="group" aria-label="Mod de exersare">
                <button aria-pressed={mode === 'wait'} onClick={() => setMode('wait')}>
                  Aștept notele (fără grabă)
                </button>
                <button aria-pressed={mode === 'tempo'} onClick={() => setMode('tempo')}>
                  Cu tempo și ritm
                </button>
              </div>
              {mode === 'wait' ? (
                <PracticePanel key={`wait-${selected.id}`} score={summary} midi={midi} onBeat={setBeat} />
              ) : (
                <RhythmPanel key={`tempo-${selected.id}`} score={summary} midi={midi} onBeat={setBeat} />
              )}
            </>
          )}
          <ScoreView xml={selected.xml} highlightBeat={practiceFor === selected.id ? beat : null} />
        </section>
      )}
    </>
  );
}
