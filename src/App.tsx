import { useState } from 'react';
import { MidiPage } from './MidiPage';
import { ScoresPage } from './ScoresPage';
import { useMidi } from './useMidi';

type Tab = 'scores' | 'midi';

export default function App() {
  const [tab, setTab] = useState<Tab>('scores');
  const midi = useMidi(); // one connection for the whole app, so it survives switching sections
  return (
    <main>
      <h1>Pian</h1>
      <nav className="tabs" aria-label="Secțiuni">
        <button aria-current={tab === 'scores' ? 'page' : undefined} onClick={() => setTab('scores')}>
          Partituri
        </button>
        <button aria-current={tab === 'midi' ? 'page' : undefined} onClick={() => setTab('midi')}>
          Test orgă (MIDI)
        </button>
      </nav>
      {tab === 'scores' ? <ScoresPage midi={midi} /> : <MidiPage midi={midi} />}
    </main>
  );
}
