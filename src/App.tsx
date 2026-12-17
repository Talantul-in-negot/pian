import { useEffect, useState } from 'react';
import { Backdrop } from './Backdrop';
import { LevelsPage } from './LevelsPage';
import { MidiPage } from './MidiPage';
import { onGoTab, type Tab } from './nav';
import { ScoresPage } from './ScoresPage';
import { useMidi } from './useMidi';

const TABS: { id: Tab; label: string }[] = [
  { id: 'levels', label: 'Niveluri' },
  { id: 'scores', label: 'Partituri' },
  { id: 'midi', label: 'Test orgă (MIDI)' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('levels');
  const midi = useMidi(); // one connection for the whole app, so it survives switching sections
  useEffect(() => onGoTab(setTab), []); // the robot's answers can send you to a section

  return (
    <>
      <Backdrop />
    <main>
      <h1>Pian</h1>
      <nav className="tabs" aria-label="Secțiuni">
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      {tab === 'levels' && <LevelsPage midi={midi} />}
      {tab === 'scores' && <ScoresPage midi={midi} />}
      {tab === 'midi' && <MidiPage midi={midi} />}
    </main>
    </>
  );
}
