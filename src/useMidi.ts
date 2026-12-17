import { useCallback, useEffect, useRef, useState } from 'react';
import { noteName, parseMidiMessage, type MidiEvent } from './midi';

export type MidiStatus = 'idle' | 'unsupported' | 'requesting' | 'ready' | 'denied';

/** `time` is when the key was struck, in performance.now() milliseconds. */
export type MidiListener = (ev: MidiEvent, time: number) => void;

export interface LogEntry {
  id: number;
  time: number;
  label: string;
}

const MAX_LOG = 12;

/**
 * Connects to every MIDI input (so Split/Dual modes on any channel are heard),
 * tracks which notes are held and keeps a short log of the latest events.
 */
export function useMidi() {
  const [status, setStatus] = useState<MidiStatus>(() =>
    typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator ? 'idle' : 'unsupported',
  );
  const [inputs, setInputs] = useState<string[]>([]);
  const [held, setHeld] = useState<ReadonlyMap<number, number>>(new Map());
  const [log, setLog] = useState<LogEntry[]>([]);
  const accessRef = useRef<MIDIAccess | null>(null);
  const nextId = useRef(0);
  const listeners = useRef(new Set<MidiListener>());

  /** Get every note event as it happens. Returns the function that stops listening. */
  const subscribe = useCallback((fn: MidiListener) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const onMessage = useCallback((e: MIDIMessageEvent) => {
    if (!e.data) return;
    const ev: MidiEvent | null = parseMidiMessage(e.data);
    if (!ev) return;
    // the event's own stamp is when the key went down, before any delay in our code;
    // fall back to now if the browser gives none or one on another clock
    const now = performance.now();
    const stamp = e.timeStamp > 0 && Math.abs(e.timeStamp - now) < 5000 ? e.timeStamp : now;
    listeners.current.forEach((fn) => fn(ev, stamp));
    setHeld((prev) => {
      const next = new Map(prev);
      if (ev.type === 'noteOn') next.set(ev.note, ev.velocity);
      else next.delete(ev.note);
      return next;
    });
    const label =
      ev.type === 'noteOn'
        ? `${noteName(ev.note)}  apăsat · forță ${ev.velocity} · canal ${ev.channel}`
        : `${noteName(ev.note)}  eliberat · canal ${ev.channel}`;
    setLog((prev) => [{ id: nextId.current++, time: Date.now(), label }, ...prev].slice(0, MAX_LOG));
  }, []);

  const attach = useCallback(
    (access: MIDIAccess) => {
      const names: string[] = [];
      access.inputs.forEach((input) => {
        input.onmidimessage = onMessage;
        names.push(input.name ?? 'Dispozitiv MIDI');
      });
      setInputs(names);
    },
    [onMessage],
  );

  const connect = useCallback(async () => {
    if (!('requestMIDIAccess' in navigator)) return setStatus('unsupported');
    setStatus('requesting');
    try {
      const access = await navigator.requestMIDIAccess();
      accessRef.current = access;
      attach(access);
      access.onstatechange = () => attach(access); // cable plugged or unplugged
      setStatus('ready');
    } catch {
      setStatus('denied');
    }
  }, [attach]);

  useEffect(
    () => () => {
      const access = accessRef.current;
      if (!access) return;
      access.onstatechange = null;
      access.inputs.forEach((input) => (input.onmidimessage = null));
    },
    [],
  );

  return { status, inputs, held, log, connect, subscribe };
}

export type MidiApi = ReturnType<typeof useMidi>;
