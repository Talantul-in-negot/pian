import { useEffect, useRef, useState } from 'react';
import { buildPieceXml, firstBarNumber, type PieceSpec } from './curriculum';
import { appendToken, bars, noteToken, removeLast, listNotes, rekey, replaceBars, setFinger, setMark, tidy, type Length } from './noteInput';
import { MAX_TEMPO, MIN_TEMPO, type Edit } from './pieceEdits';
import type { MidiApi } from './useMidi';

interface Props {
  /** The piece as it is now (with any earlier edit). */
  spec: PieceSpec;
  edited: boolean;
  /** The piece as it came with the app, before any edit. */
  original: PieceSpec;
  /** Tells whether something is written here and not applied yet. */
  onUnsaved: (unsaved: boolean) => void;
  onApply: (edit: Edit) => void;
  onReset: () => void;
  midi: MidiApi;
}

const LENGTHS: { id: Length; label: string }[] = [
  { id: 'w', label: 'întreagă' },
  { id: 'h', label: 'doime' },
  { id: 'q', label: 'pătrime' },
  { id: 'e', label: 'optime' },
  { id: 's', label: '16-ime' },
];

/** Notes struck within this time are one chord. */
const CHORD_MS = 140;

/** Lets the learner change a piece's notes and tempo, in the same notation the pieces are written in. */
export function PieceEditor({ spec, edited, original, onUnsaved, onApply, onReset, midi }: Props) {
  const [open, setOpen] = useState(false);
  const [rh, setRh] = useState(spec.rh);
  const [lh, setLh] = useState(spec.lh ?? '');
  const [tempo, setTempo] = useState(String(spec.tempo));
  const [error, setError] = useState<string | null>(null);
  // writing by playing: which hand, the length of the next note, and the keys struck for it
  const [listening, setListening] = useState(false); // off by default, so practising with the editor open writes nothing
  const [hand, setHand] = useState<'rh' | 'lh'>('rh');
  const [length, setLength] = useState<Length>('q');
  const [dotted, setDotted] = useState(false);
  // writing only a section: the notes go into a draft that then replaces bars from..to of the hand
  const [section, setSection] = useState(false);
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState('1');
  const [draft, setDraft] = useState('');
  // fingering: the note picked on the chosen hand, and whether its number gets a circle
  const [picked, setPicked] = useState<string | null>(null);
  const [circle, setCircle] = useState(false);
  const live = useRef({ hand, length, dotted, spec, section });
  live.current = { hand, length, dotted, spec, section };
  const pending = useRef<{ notes: number[]; timer?: ReturnType<typeof setTimeout> }>({ notes: [] });

  const write = (midis: number[]) => {
    const { hand: h, length: l, dotted: d, spec: sp, section: sec } = live.current;
    const token = noteToken(midis, l, d, sp.fifths ?? 0);
    try {
      if (sec) setDraft((t) => appendToken(t, token, sp.time));
      else (h === 'rh' ? setRh : setLh)((t) => appendToken(t, token, sp.time));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nota nu poate fi scrisă.');
    }
  };

  const { subscribe } = midi; // stable: the effect must not restart on every key struck
  useEffect(() => {
    if (!open || !listening) return;
    const p = pending.current;
    const stop = subscribe((ev) => {
      if (ev.type !== 'noteOn') return;
      p.notes.push(ev.note);
      clearTimeout(p.timer);
      p.timer = setTimeout(() => {
        const notes = p.notes;
        p.notes = [];
        write(notes);
      }, CHORD_MS);
    });
    return () => {
      stop();
      clearTimeout(p.timer);
      p.notes = [];
    };
  }, [open, listening, subscribe]);

  useEffect(() => {
    setRh(spec.rh);
    setLh(spec.lh ?? '');
    setTempo(String(spec.tempo));
    setError(null);
  }, [spec.rh, spec.lh, spec.tempo]);

  const unsaved = tidy(rh) !== tidy(spec.rh) || tidy(lh) !== tidy(spec.lh ?? '') || Number(tempo) !== spec.tempo;
  useEffect(() => onUnsaved(unsaved), [unsaved, onUnsaved]);

  /** Put the boxes back to what the score shows. */
  function discard() {
    setRh(spec.rh);
    setLh(spec.lh ?? '');
    setTempo(String(spec.tempo));
    setError(null);
  }

  // bars are numbered as on the score: a pickup bar is 0
  const first = firstBarNumber(spec.rh, spec.time);

  function putSection() {
    const a = Math.round(Number(from));
    const b = Math.round(Number(to));
    if (!(a >= first) || !(b >= a)) {
      setError(`Alege măsurile: „de la” trebuie să fie cel puțin ${first}, iar „până la” nu mai mic decât „de la”.`);
      return;
    }
    const mine = hand === 'rh' ? rh : lh;
    const offset = 1 - first; // the printed number, as a position counted from 1
    if (a + offset > bars(mine).length + 1) {
      const lastBar = bars(mine).length - offset;
      setError(`Mâna are măsuri până la ${lastBar}; secțiunea poate începe cel mult la măsura ${lastBar + 1}.`);
      return;
    }
    (hand === 'rh' ? setRh : setLh)(replaceBars(mine, a + offset, b + offset, draft));
    setDraft('');
    setError(null);
  }

  const notes = listNotes(hand === 'rh' ? rh : lh);
  const keyOf = (n: { bar: number; token: number; note: number }) => `${hand}:${n.bar}:${n.token}:${n.note}`;
  const chosen = notes.find((n) => keyOf(n) === picked);

  /** Change the picked note and show it on the score at once. */
  function change(make: (text: string, at: NonNullable<typeof chosen>) => string) {
    if (!chosen) return;
    try {
      const next = make(hand === 'rh' ? rh : lh, chosen);
      const edit: Edit = { rh: tidy(hand === 'rh' ? next : rh), lh: tidy(hand === 'lh' ? next : lh), tempo: Math.round(Number(tempo)) };
      buildPieceXml({ ...spec, ...edit });
      (hand === 'rh' ? setRh : setLh)(next);
      setError(null);
      onApply(edit);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nota nu poate fi schimbată.');
    }
  }
  const putFinger = (finger: string | null, circled = circle) => change((text, at) => setFinger(text, at, finger, circled));

  const fifths = spec.fifths ?? 0;
  const keyName = fifths === 0 ? 'fără diezi sau bemoli' : fifths > 0 ? `${fifths} ♯` : `${-fifths} ♭`;

  /** One sharp more (+1) or one sharp less / one flat more (-1), shown on the score at once. */
  function moveKey(step: number) {
    const to = fifths + step;
    const nextRh = rekey(rh, fifths, to, original.rh, original.fifths ?? 0);
    const nextLh = rekey(lh, fifths, to, original.lh ?? '', original.fifths ?? 0);
    const edit: Edit = { rh: tidy(nextRh), lh: tidy(nextLh), tempo: Math.round(Number(tempo)), fifths: to };
    try {
      buildPieceXml({ ...spec, ...edit });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Armura nu poate fi schimbată.');
      return;
    }
    setRh(nextRh);
    setLh(nextLh);
    setError(null);
    onApply(edit);
  }

  function apply() {
    const bpm = Math.round(Number(tempo));
    if (!Number.isFinite(bpm) || bpm < MIN_TEMPO || bpm > MAX_TEMPO) {
      setError(`Tempoul trebuie să fie între ${MIN_TEMPO} și ${MAX_TEMPO}.`);
      return;
    }
    const edit: Edit = { rh: tidy(rh), lh: tidy(lh), tempo: bpm };
    try {
      buildPieceXml({ ...spec, ...edit }); // throws, with the measure, if a bar does not add up
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Piesa nu poate fi construită.');
      return;
    }
    setError(null);
    onApply(edit);
  }

  if (!open) {
    return (
      <p>
        <button className="secondary" onClick={() => setOpen(true)}>
          Modifică piesa{edited ? ' (modificată)' : ''}
        </button>
      </p>
    );
  }

  return (
    <section className="editor" aria-label="Modifică piesa">
      <p className="hint">
        Note: litera, <code>#</code> sau <code>b</code>, octava (<code>C4</code> = do din mijloc) și durata{' '}
        <code>w</code> <code>h</code> <code>q</code> <code>e</code> <code>s</code> (întreagă, doime, pătrime, optime, șaisprezecime); un punct adaugă
        jumătate. Pauză: <code>rq</code>. Acord: <code>C3h+G3h</code>. Măsurile se despart cu <code>|</code> și fiecare
        trebuie să aibă exact timpii măsurii. Mâna stângă are același număr de măsuri ca dreapta.
      </p>
      <div className="note-input" role="group" aria-label="Notează cântând la orgă">
        <p className="hint">
          <b>Notează cântând:</b> alege mâna și durata, apoi cântă la orgă; nota (sau acordul, dacă apeși mai multe clape
          deodată) se scrie singură, iar măsura se închide când e plină. Apoi apasă „Aplică”.
          {midi.status !== 'ready' && ' Orga nu e conectată: conecteaz-o mai jos, la „Conectează orga”.'}
        </p>
        <div className="practice-row">
          <button className={listening ? 'primary' : 'secondary'} aria-pressed={listening} onClick={() => setListening((v) => !v)}>
            {listening ? 'Ascult orga: notele se scriu (apasă ca să oprești)' : 'Începe să scrii cu orga'}
          </button>
        </div>
        <div className="practice-row">
          <button aria-pressed={hand === 'rh'} onClick={() => setHand('rh')}>
            Mâna dreaptă
          </button>
          <button aria-pressed={hand === 'lh'} onClick={() => setHand('lh')}>
            Mâna stângă
          </button>
        </div>
        <div className="practice-row">
          {LENGTHS.map((l) => (
            <button key={l.id} aria-pressed={length === l.id} onClick={() => setLength(l.id)}>
              {l.label}
            </button>
          ))}
          <label>
            <input type="checkbox" checked={dotted} onChange={(e) => setDotted(e.target.checked)} /> cu punct
          </label>
        </div>
        <div className="practice-row">
          <label>
            <input type="checkbox" checked={section} onChange={(e) => setSection(e.target.checked)} /> doar o secțiune
          </label>
          {section && (
            <>
              <label>
                măsurile de la <input type="number" min={first} value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label>
                până la <input type="number" min={first} value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </>
          )}
        </div>
        {section && (
          <p className="hint">
            Ce cânți se adună aici: <code>{draft || '(nimic încă)'}</code>{' '}
            <button className="secondary" onClick={putSection} disabled={!draft}>
              Pune în măsurile {from}–{to}
            </button>{' '}
            <button className="secondary" onClick={() => setDraft('')} disabled={!draft}>
              Șterge secțiunea scrisă
            </button>
          </p>
        )}
        <div className="practice-row">
          <button className="secondary" onClick={() => write([])}>
            Pauză
          </button>
          <button
            className="secondary"
            onClick={() => (section ? setDraft(removeLast(draft)) : hand === 'rh' ? setRh(removeLast(rh)) : setLh(removeLast(lh)))}
          >
            Șterge ultima notă
          </button>
          <button className="secondary" onClick={() => (section ? setDraft((t) => t.trimEnd() + ' |') : hand === 'rh' ? setRh((t) => t.trimEnd() + ' |') : setLh((t) => t.trimEnd() + ' |'))}>
            Închide măsura
          </button>
        </div>
      </div>
      <div className="note-input" role="group" aria-label="Armura">
        <p className="hint">
          <b>Armura (gama):</b> notele rămân pe aceleași linii; cele atinse de armură urcă sau coboară cu un semiton.
        </p>
        <div className="practice-row">
          <button className="secondary" disabled={fifths <= -7} onClick={() => moveKey(-1)}>
            ▼ coboară (♭)
          </button>
          <b>{keyName}</b>
          <button className="secondary" disabled={fifths >= 7} onClick={() => moveKey(1)}>
            ▲ urcă (♯)
          </button>
          <button
            className="secondary"
            disabled={fifths === 0}
            aria-pressed={!!spec.circledKey}
            onClick={() => onApply({ rh: spec.rh, lh: spec.lh, tempo: spec.tempo, circledKey: !spec.circledKey })}
          >
            {spec.circledKey ? 'Scoate cercul de pe armură' : '○ Încercuiește armura'}
          </button>
        </div>
      </div>
      <div className="note-input" role="group" aria-label="Degetație">
        <p className="hint">
          <b>Degetație:</b> alege mâna de mai sus, apasă pe nota dorită, apoi pe cifra ei. Cifra apare deasupra notei doar la
          notele alese. „Încercuit” pune cifra în cerc, iar „Încercuiește nota” pune cercul în jurul notei.
        </p>
        <div className="note-chips">
          {notes.map((n, i) => (
            <span key={keyOf(n)}>
              {(i === 0 || notes[i - 1].bar !== n.bar) && <span className="bar-label">m{n.bar + first}</span>}
              <button
                type="button"
                className={`chip${n.marked ? ' marked' : ''}`}
                aria-pressed={picked === keyOf(n)}
                onClick={() => {
                  setPicked(keyOf(n));
                  setCircle(n.circled);
                }}
              >
                {n.name}
                {n.finger && <sup className={n.circled ? 'circled' : ''}>{n.finger}</sup>}
              </button>
            </span>
          ))}
        </div>
        <div className="practice-row">
          {['1', '2', '3', '4', '5'].map((f) => (
            <button key={f} className="secondary" disabled={!chosen} aria-pressed={chosen?.finger === f} onClick={() => putFinger(f)}>
              {f}
            </button>
          ))}
          <label>
            <input
              type="checkbox"
              checked={circle}
              onChange={(e) => {
                setCircle(e.target.checked);
                if (chosen?.finger) putFinger(chosen.finger, e.target.checked);
              }}
            />{' '}
            încercuit
          </label>
          <button className="secondary" disabled={!chosen?.finger} onClick={() => putFinger(null)}>
            Șterge cifra
          </button>
          <button className="secondary" disabled={!chosen} aria-pressed={!!chosen?.marked} onClick={() => change((text, at) => setMark(text, at, !at.marked))}>
            {chosen?.marked ? 'Scoate cercul de pe notă' : 'Încercuiește nota'}
          </button>
        </div>
      </div>
      <label>
        Mâna dreaptă
        <textarea value={rh} onChange={(e) => setRh(e.target.value)} rows={6} spellCheck={false} />
      </label>
      <label>
        Mâna stângă (poate rămâne goală)
        <textarea value={lh} onChange={(e) => setLh(e.target.value)} rows={4} spellCheck={false} />
      </label>
      <div className="practice-row">
        <label>
          Tempo{' '}
          <input type="number" min={MIN_TEMPO} max={MAX_TEMPO} value={tempo} onChange={(e) => setTempo(e.target.value)} />
        </label>
        <button className="primary" onClick={apply}>
          Aplică
        </button>
        {unsaved && (
          <button className="secondary" onClick={discard}>
            Renunță la ce n-am aplicat
          </button>
        )}
        {edited && (
          <button className="secondary" onClick={onReset}>
            Înapoi la original
          </button>
        )}
        <button className="secondary" onClick={() => setOpen(false)}>
          Închide
        </button>
      </div>
      {error && (
        <p className="msg error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
