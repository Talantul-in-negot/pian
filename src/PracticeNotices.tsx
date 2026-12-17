import { KEY_RANGE } from './midi';
import type { Step } from './practice';
import type { MidiApi } from './useMidi';

export const isConnected = (midi: MidiApi) => midi.status === 'ready' && midi.inputs.length > 0;

/** What may keep practice from working: no organ, notes the organ does not have, nothing to play. */
export function PracticeNotices({ midi, steps }: { midi: MidiApi; steps: Step[] }) {
  const outOfRange = steps.filter((s) => s.notes.some((n) => n < KEY_RANGE.low || n > KEY_RANGE.high)).length;
  return (
    <>
      {!isConnected(midi) && (
        <p className={`msg ${midi.status === 'ready' ? 'warn' : ''}`}>
          {midi.status === 'unsupported' && 'Browserul acesta nu poate citi MIDI. Folosește Chrome sau Edge.'}
          {midi.status === 'denied' && 'Accesul la MIDI a fost refuzat. Permite-l din lacătul de lângă adresă.'}
          {midi.status === 'ready' && 'Orga nu este găsită. Verifică cablul și că e pornită.'}
          {(midi.status === 'idle' || midi.status === 'requesting') && 'Ca să exersezi, conectează mai întâi orga. '}
          {(midi.status === 'idle' || midi.status === 'denied') && (
            <button className="secondary" onClick={midi.connect}>
              Conectează orga
            </button>
          )}
        </p>
      )}
      {outOfRange > 0 && (
        <p className="msg warn">
          {outOfRange} pași au note în afara clapelor orgii (E1–G7), deci nu pot fi cântate pe ea.
        </p>
      )}
      {steps.length === 0 && <p className="msg warn">Nu există note pentru mâna aleasă.</p>}
    </>
  );
}
