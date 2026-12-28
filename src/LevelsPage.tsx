import { useCallback, useMemo, useRef, useState } from 'react';
import { LEVELS, PATH, pieceById, type Piece } from './curriculum';
import { PieceEditor } from './PieceEditor';
import { loadEdits, saveEdits, withEdit, type Edit, type Edits } from './pieceEdits';
import { NotePopup, type Picked } from './NotePopup';
import { midiOfName, timedNotes, timedRests, markSection, nextBeat } from './noteInput';
import { REST, type NoteHit } from './circles';
import { PieceHistory } from './PieceHistory';
import { PracticeArea } from './PracticeArea';
import {
  applyResult, isUnlocked, levelStatus, loadProgress, nextPiece, saveProgress, starsOf, STARS_TO_UNLOCK, type Progress, type Result,
} from './progress';
import { robotCelebrate, robotReact } from './robot';
import { recordRun } from './shared';
import { parseMusicXml } from './score';
import { ScoreView } from './ScoreView';
import type { MidiApi } from './useMidi';

const starsText = (n: number) => `${n} ${n === 1 ? 'stea' : 'stele'}`;
const Stars = ({ n }: { n: number }) => (
  <span className="stars" role="img" aria-label={`${n} din 3 stele`}>
    {'★'.repeat(n)}
    {'☆'.repeat(3 - n)}
  </span>
);

/** What to do for the next star, given the stars the piece has now. */
function hintFor(stars: number): string {
  if (stars === 0) return 'Prima stea: termină piesa cu ambele mâini, cu cel puțin 40% la „Aștept notele” sau la „Cu tempo”.';
  if (stars === 1) return 'A doua stea: cel puțin 85% la „Aștept notele” sau 60% la „Cu tempo”.';
  if (stars === 2) return 'A treia stea: ritm de cel puțin 85% la „Cu tempo”, la viteza de 75% sau mai mare.';
  return 'Ai toate stelele la piesa asta!';
}

interface Outcome {
  text: string;
  next: Piece | null;
}

export function LevelsPage({ midi }: { midi: MidiApi }) {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  const [selectedId, setSelectedId] = useState(() => nextPiece(loadProgress(), PATH).id);
  const [beat, setBeat] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  // results can follow each other before React re-renders, so keep the latest progress here too
  const latest = useRef(progress);
  const [edits, setEdits] = useState<Edits>(() => loadEdits());
  const [editRev, setEditRev] = useState(0); // restarts the practice panels when the notes change
  const [unsaved, setUnsaved] = useState(false); // text written in the editor and not applied yet
  const base = pieceById(selectedId) ?? PATH[0];
  const piece = useMemo(() => withEdit(base, edits[base.id]), [base, edits]);
  const score = useMemo(() => parseMusicXml(piece.xml, piece.title), [piece]);
  const total = PATH.length * 3;
  const earned = PATH.reduce((s, p) => s + starsOf(progress, p.id), 0);
  const resume = nextPiece(progress, PATH);

  // the note clicked on the score, by its place in the hand's text (so it stays picked while it is being changed)
  const [at, setAt] = useState<{ hand: 'rh' | 'lh'; bar: number; token: number; note: number } | null>(null);
  const [rangeFrom, setRangeFrom] = useState<number | null>(null); // the beat a section to circle starts on
  const [bothHands, setBothHands] = useState(false);
  const picked = useMemo<Picked | null>(() => {
    if (!at) return null;
    const text = (at.hand === 'rh' ? piece.spec.rh : piece.spec.lh) ?? '';
    const found = timedNotes(text).find((n) => n.bar === at.bar && n.token === at.token && n.note === at.note);
    if (found) return { ...found, hand: at.hand };
    const rest = timedRests(text).find((r) => r.bar === at.bar && r.token === at.token);
    return rest ? { ...rest, hand: at.hand, rest: true, name: 'pauză', finger: null, circled: false, marked: false, lined: false, arc: null, span: 1 } : null;
  }, [at, piece]);
  const selected = useMemo<NoteHit | null>(
    () => (picked ? { beat: picked.start, staff: picked.hand === 'rh' ? 1 : 2, midi: picked.rest ? REST : midiOfName(picked.name) } : null),
    [picked],
  );
  const closeNote = () => {
    setAt(null);
    setRangeFrom(null);
  };
  const pickNote = (hit: NoteHit | null) => {
    if (!hit) return closeNote();
    if (rangeFrom !== null && picked) {
      // the second click ends the section, in the hand the first note is in
      // clicked on the other staff: the section takes both
      const other = hit.staff === 2 ? 'lh' : 'rh';
      const end = nextBeat((other === 'rh' ? piece.spec.rh : piece.spec.lh) ?? '', hit.beat);
      const startEnd = nextBeat((picked.hand === 'rh' ? piece.spec.rh : piece.spec.lh) ?? '', rangeFrom);
      circle(Math.min(rangeFrom, hit.beat), Math.max(end, startEnd), bothHands || other !== picked.hand);
      return setRangeFrom(null);
    }
    const hand = hit.staff === 2 ? 'lh' : 'rh';
    const text = (hand === 'rh' ? piece.spec.rh : piece.spec.lh) ?? '';
    const found =
      hit.midi === REST
        ? timedRests(text).find((r) => Math.abs(r.start - hit.beat) < 1e-3)
        : timedNotes(text).find((n) => Math.abs(n.start - hit.beat) < 1e-3 && midiOfName(n.name) === hit.midi);
    setAt(found ? { hand, bar: found.bar, token: found.token, note: found.note } : null);
  };

  const circle = (from: number, before: number, both: boolean) => {
    if (!picked) return;
    const hands = (both && piece.spec.lh ? (['rh', 'lh'] as const) : [picked.hand]).map((hand) => hand);
    const marked = markSection(hands.map((hand) => (hand === 'rh' ? piece.spec.rh : piece.spec.lh) ?? ''), from, before);
    const edit = { rh: piece.spec.rh, lh: piece.spec.lh, tempo: piece.spec.tempo };
    hands.forEach((hand, i) => (edit[hand] = marked[i]));
    changeEdit(edit);
  };
  const circleBar = () => {
    if (!picked) return;
    const text = (picked.hand === 'rh' ? piece.spec.rh : piece.spec.lh) ?? '';
    const inBar = timedNotes(text).filter((n) => n.bar === picked.bar).map((n) => n.start);
    const later = timedNotes(text).filter((n) => n.bar > picked.bar).map((n) => n.start);
    circle(Math.min(...inBar), Math.min(...later), bothHands);
  };

  const select = (id: string) => {
    setAt(null);
    setRangeFrom(null);
    setSelectedId(id);
    setBeat(null);
    setOutcome(null);
  };

  const changeEdit = (edit: Edit | null) => {
    const next = { ...edits };
    // a change of notes keeps the key signature, its circle and the text under the notes
    const { fifths, circledKey, lyrics } = edits[base.id] ?? {};
    if (edit) next[base.id] = { ...(fifths !== undefined && { fifths }), ...(circledKey !== undefined && { circledKey }), ...(lyrics !== undefined && { lyrics }), ...edit };
    else delete next[base.id];
    setEdits(next);
    setSaveFailed(!saveEdits(next));
    setEditRev((n) => n + 1);
    setBeat(null);
    setOutcome(null);
  };

  const onResult = useCallback(
    (r: Result) => {
      const applied = applyResult(latest.current, PATH, piece.id, r);
      latest.current = applied.progress;
      setProgress(applied.progress);
      setSaveFailed(!saveProgress(applied.progress));
      robotReact(r.percent);
      recordRun(piece, r, applied.stars, applied.gained > 0 && applied.stars === applied.gained);

      if (r.hand !== 'both') {
        setOutcome({ text: 'Ai exersat o singură mână. Stelele se dau când cânți cu ambele mâini.', next: null });
        return;
      }
      if (applied.gained <= 0) {
        setOutcome({ text: `Rezultat: ${r.percent}%. ${hintFor(applied.stars)}`, next: null });
        return;
      }
      const parts = [`Ai ${starsText(applied.stars)} la „${piece.title}”.`];
      if (applied.unlocked) parts.push(`S-a deschis „${applied.unlocked.title}”.`);
      if (applied.levelComplete) parts.push(`Nivelul ${piece.level} e terminat!`);
      setOutcome({ text: parts.join(' '), next: applied.unlocked });
      robotCelebrate({
        stars: applied.gained,
        big: applied.newLevel || applied.levelComplete,
        text: applied.newLevel
          ? `Nivelul ${applied.unlocked!.level} s-a deschis!`
          : applied.levelComplete
            ? 'Nivel terminat!'
            : applied.unlocked
              ? 'Piesă nouă deschisă!'
              : starsText(applied.stars),
      });
    },
    [piece],
  );

  const stars = starsOf(progress, piece.id);

  return (
    <>
      <p className="lead">
        Piesele tale. Primești până la 3 stele la fiecare piesă, iar toate piesele sunt deschise. Stelele se dau când cânți cu ambele mâini. Ai <b>{earned}</b> din {total}.
      </p>

      {resume && (
        <p>
          <button className="secondary" onClick={() => select(resume.id)}>
            Continuă: {resume.title}
          </button>
        </p>
      )}

      {LEVELS.map((level) => {
        const status = levelStatus(progress, PATH, level);
        return (
          <section key={level.id} className={`level${status.unlocked ? '' : ' locked'}`} aria-label={`Nivelul ${level.id}`}>
            <h2>
              Nivelul {level.id} · {level.title}{' '}
              <span className="level-stars">
                ★ {status.stars}/{status.maxStars}
                {status.complete && ' · terminat'}
              </span>
            </h2>
            <p className="level-goal">{level.goal}</p>
            <ul className="piece-list">
              {level.pieces.map((p) => {
                const open = isUnlocked(progress, PATH, p.id);
                return (
                  <li key={p.id}>
                    <button
                      className={`piece${p.id === piece.id ? ' active' : ''}`}
                      disabled={!open}
                      aria-current={p.id === piece.id}
                      title={open ? undefined : `Se deschide cu ${STARS_TO_UNLOCK} stele la piesa dinainte`}
                      onClick={() => select(p.id)}
                    >
                      <span className="piece-title">{open ? p.title : `🔒 ${p.title}`}</span>
                      <Stars n={starsOf(progress, p.id)} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <section className="current" aria-label="Piesa aleasă">
        <h2>
          {piece.title} <Stars n={stars} />
        </h2>
        <p className="score-info">
          Nivelul {piece.level} · tempo {piece.tempo} · {hintFor(stars)}
        </p>
        <PieceEditor key={piece.id} spec={piece.spec} edited={!!edits[piece.id]} original={base.spec} onUnsaved={setUnsaved} onApply={changeEdit} onReset={() => changeEdit(null)} midi={midi} />
        <PracticeArea key={`practice-${piece.id}`} scoreKey={`${piece.id}:${editRev}`} score={score} midi={midi} onBeat={setBeat} onResult={onResult} />
        <PieceHistory progress={progress[piece.id]} />
        {outcome && (
          <p className="msg ok" role="status">
            {outcome.text}{' '}
            {outcome.next && (
              <button className="secondary" onClick={() => select(outcome.next!.id)}>
                Mergi la „{outcome.next.title}”
              </button>
            )}
          </p>
        )}
        {saveFailed && <p className="msg error">Progresul sau modificările nu s-au putut salva în browser (spațiu plin sau mod privat).</p>}
        <p className="hint">Apasă pe o notă din partitură ca să-i pui degetația, să-i schimbi valoarea sau nota, ori s-o încercuiești.</p>
        <ScoreView xml={piece.xml} highlightBeat={beat} onPick={pickNote} selected={selected} />
        {picked && <NotePopup key={`${piece.id}:${at!.hand}`} spec={piece.spec} note={picked} unsaved={unsaved} choosingEnd={rangeFrom !== null} bothHands={bothHands} onBothHands={setBothHands} onCircleBar={circleBar} onChooseEnd={(on) => (on && !unsaved ? setRangeFrom(picked.start) : setRangeFrom(null))} onApply={changeEdit} onClose={closeNote} />}
      </section>
    </>
  );
}
