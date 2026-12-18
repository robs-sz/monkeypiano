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
  lastNoteAt: number | null
  recent: MidiNote[]
}

export interface MidiNote {
  note: number
  raw: number
  channel: number
  device: string
  duplicate: boolean
}

export const DUPLICATE_MS = 30
const RECENT_MAX = 8

export const midiStore = createStore<MidiState>({
  status: typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator ? 'pending' : 'unsupported',
  inputs: [],
  error: null,
  lastNoteAt: null,
  recent: [],
})

export function parseNoteOn(data: Uint8Array | null | undefined): number | null {
  if (!data || data.length < 3) return null
  const type = data[0]! & 0xf0
  const note = data[1]!
  const velocity = data[2]!
  if (type === 0x90 && velocity > 0) return note
  return null
}

export function isDuplicate(last: Map<number, number>, note: number, t: number): boolean {
  const prev = last.get(note)
  last.set(note, t)
  return prev !== undefined && t - prev >= 0 && t - prev < DUPLICATE_MS
}
const lastByNote = new Map<number, number>()

let keyShift = 0
export const setKeyShift = (n: number) => {
  keyShift = n
}

function handleMessage(e: MIDIMessageEvent) {
  if (typeof document !== 'undefined' && document.hidden) return
  const raw = parseNoteOn(e.data)
  if (raw === null) return
  const note = Math.min(127, Math.max(0, raw + keyShift))
  const t = e.timeStamp || performance.now()
  const duplicate = isDuplicate(lastByNote, note, t)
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
    input.onmidimessage = handleMessage
    if (input.state === 'connected') {
      inputs.push({ id: input.id, name: input.name ?? 'Unknown device', manufacturer: input.manufacturer ?? '' })
    }
  })
  midiStore.setState((s) => ({ ...s, status: 'ready', inputs }))
}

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
