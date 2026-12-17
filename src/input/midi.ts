/**
 * Web MIDI service. Created once, outside React; state lives in a TanStack Store so UI
 * components can subscribe to just the slice they show.
 *
 * - Accepts note-on from all 16 channels (status byte is masked).
 * - Note-off and note-on with velocity 0 are ignored: only key presses count.
 * - The same note again within DUPLICATE_MS counts once: a keyboard in layer mode sends every
 *   key on two channels, and some devices show up as two ports.
 * - Hot-plug: on every statechange the input list is rebuilt and listeners re-attached.
 * - Notes arriving while the tab is hidden are dropped.
 */
import { createStore } from '@tanstack/react-store'
import { emitNote } from './bus'

export type MidiStatus = 'unsupported' | 'pending' | 'denied' | 'ready'

export interface MidiDevice {
  id: string
  name: string
  manufacturer: string
}

export interface MidiState {
  status: MidiStatus
  inputs: MidiDevice[]
  error: string | null
  /** performance.now() of the last note-on from any device. */
  lastNoteAt: number | null
  /** The latest note-ons, newest first, for the MIDI monitor in Settings. */
  recent: MidiNote[]
}

export interface MidiNote {
  /** The note as the app reads it (after the key shift). */
  note: number
  /** The note the keyboard sent. */
  raw: number
  /** 1–16. */
  channel: number
  device: string
  /** Ignored as a repeat of the same note (layer mode, or a second port). */
  duplicate: boolean
}

/** A repeat of the same note within this many ms is the same key press. */
export const DUPLICATE_MS = 30
const RECENT_MAX = 8

export const midiStore = createStore<MidiState>({
  status: typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator ? 'pending' : 'unsupported',
  inputs: [],
  error: null,
  lastNoteAt: null,
  recent: [],
})

/** Parses a raw MIDI message; returns the note number for a real note-on, else null. */
export function parseNoteOn(data: Uint8Array | null | undefined): number | null {
  if (!data || data.length < 3) return null
  const type = data[0]! & 0xf0
  const note = data[1]!
  const velocity = data[2]!
  if (type === 0x90 && velocity > 0) return note
  return null
}

/** Whether a note-on at `t` repeats the same note within DUPLICATE_MS; records it either way. */
export function isDuplicate(last: Map<number, number>, note: number, t: number): boolean {
  const prev = last.get(note)
  last.set(note, t)
  return prev !== undefined && t - prev >= 0 && t - prev < DUPLICATE_MS
}
const lastByNote = new Map<number, number>()

let keyShift = 0
/** Semitones added to every incoming note (from the middle C calibration in settings). */
export const setKeyShift = (n: number) => {
  keyShift = n
}

function handleMessage(e: MIDIMessageEvent) {
  if (typeof document !== 'undefined' && document.hidden) return
  const raw = parseNoteOn(e.data)
  if (raw === null) return
  const note = Math.min(127, Math.max(0, raw + keyShift))
  // The event's own timestamp (when the message arrived, same clock as performance.now())
  // keeps timing honest if the page was busy.
  const t = e.timeStamp || performance.now()
  const duplicate = isDuplicate(lastByNote, note, t)
  // Feedback first; bookkeeping for the status badge and monitor after.
  if (!duplicate) emitNote(note, 'midi', t)
  const entry: MidiNote = {
    note,
    raw,
    channel: (e.data![0]! & 0x0f) + 1,
    device: (e.target as MIDIInput | null)?.name ?? 'unknown',
    duplicate,
  }
  midiStore.setState((s) => ({ ...s, lastNoteAt: performance.now(), recent: [entry, ...s.recent].slice(0, RECENT_MAX) }))
}

let access: MIDIAccess | null = null
let started = false

function syncInputs() {
  if (!access) return
  const inputs: MidiDevice[] = []
  access.inputs.forEach((input) => {
    // Re-assigning the handler is idempotent, so calling this on every statechange is safe.
    input.onmidimessage = handleMessage
    if (input.state === 'connected') {
      inputs.push({ id: input.id, name: input.name ?? 'Unknown device', manufacturer: input.manufacturer ?? '' })
    }
  })
  midiStore.setState((s) => ({ ...s, status: 'ready', inputs }))
}

/** Requests MIDI access once. Safe to call repeatedly. */
export async function initMidi(): Promise<void> {
  if (started) return
  started = true
  if (!('requestMIDIAccess' in navigator)) {
    midiStore.setState((s) => ({ ...s, status: 'unsupported' }))
    return
  }
  try {
    access = await navigator.requestMIDIAccess({ sysex: false })
    access.onstatechange = syncInputs
    syncInputs()
  } catch (err) {
    midiStore.setState((s) => ({ ...s, status: 'denied', error: err instanceof Error ? err.message : String(err) }))
  }
}

export const isCasio = (d: MidiDevice) => /casio/i.test(`${d.name} ${d.manufacturer}`)
