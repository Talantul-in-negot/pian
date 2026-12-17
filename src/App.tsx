import { Keyboard } from './Keyboard';
import { noteName } from './midi';
import { useMidi } from './useMidi';

export default function App() {
  const { status, inputs, held, log, connect } = useMidi();
  const heldNotes = [...held.keys()].sort((a, b) => a - b).map(noteName);

  return (
    <main>
      <h1>Pian · test conexiune</h1>
      <p className="lead">
        Conectează orga la laptop cu cablul USB (portul <b>USB TO HOST</b>), pornește orga, apoi apasă butonul.
      </p>

      {status === 'unsupported' && (
        <p className="msg error">
          Browserul acesta nu poate citi MIDI. Folosește <b>Chrome</b> sau <b>Edge</b> pe laptop.
        </p>
      )}
      {status === 'denied' && (
        <p className="msg error">
          Accesul la MIDI a fost refuzat. Permite-l din lacătul de lângă adresă, apoi reîncarcă pagina.
        </p>
      )}

      {(status === 'idle' || status === 'denied') && (
        <button className="primary" onClick={connect}>
          Conectează orga
        </button>
      )}
      {status === 'requesting' && <p className="msg">Aștept permisiunea din browser…</p>}

      {status === 'ready' && (
        <>
          <p className={`msg ${inputs.length ? 'ok' : 'warn'}`}>
            {inputs.length
              ? `Conectat: ${inputs.join(', ')}`
              : 'Niciun dispozitiv MIDI găsit. Verifică cablul și că orga e pornită; dacă alt program muzical e deschis, închide-l.'}
          </p>
          <Keyboard held={held} />
          <p className="held">{heldNotes.length ? `Apăsate acum: ${heldNotes.join('  ')}` : 'Apasă clape pe orgă…'}</p>
          <ul className="log" aria-live="polite">
            {log.map((l) => (
              <li key={l.id}>{l.label}</li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
