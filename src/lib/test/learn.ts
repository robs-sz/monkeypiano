import { isBlackKey, nameToMidi, type Midi } from '../music/notes'
import type { Clef } from './config'
import { missScore, type NoteStat } from './scoring'

export const LANDMARKS: Record<Clef, Midi[]> = {
  treble: ['C4', 'G4', 'C5'].map((n) => nameToMidi(n)!),
  bass: ['C3', 'F3', 'C4'].map((n) => nameToMidi(n)!),
  grand: ['F3', 'C4', 'G4'].map((n) => nameToMidi(n)!),
}

export const LEARN_MIN = 3
export const LEARN_MIN_SEEN = 3
export const LEARN_TARGET = 0.9
export const NEW_NOTE_WEIGHT = 3

const LETTER_OF_PC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]
const staffPos = (m: Midi) => Math.floor(m / 12) * 7 + LETTER_OF_PC[m % 12]!

export function nextNote(pool: Midi[], known: Midi[]): Midi | null {
  const rest = pool.filter((m) => !known.includes(m))
  if (rest.length === 0) return null
  const centre = staffPos(pool[Math.floor(pool.length / 2)]!)
  const steps = (m: Midi) =>
    known.length ? Math.min(...known.map((k) => Math.abs(staffPos(k) - staffPos(m)))) : Math.abs(staffPos(m) - centre)
  const distance = (m: Midi) => (isBlackKey(m) ? 1000 : 0) + steps(m)
  return rest.reduce((best, m) => (distance(m) < distance(best) ? m : best))
}

export function learnNotes(pool: Midi[], learned: Midi[], clef: Clef): Midi[] {
  const notes = pool.filter((m) => learned.includes(m) || LANDMARKS[clef].includes(m))
  while (notes.length < LEARN_MIN) {
    const next = nextNote(pool, notes)
    if (next === null) break
    notes.push(next)
  }
  return notes.sort((a, b) => a - b)
}

export function passedLearnTest(noteStats: NoteStat[], notes: Midi[], namesAlways: boolean): boolean {
  if (namesAlways) return false
  return notes.every((m) => {
    const n = noteStats.find((s) => s.midi === m)
    return !!n && n.seen >= LEARN_MIN_SEEN && 1 - missScore(n) / n.seen >= LEARN_TARGET
  })
}

export function learnWeights(learned: Midi[], notes: Midi[]): Record<Midi, number> {
  const newest = learned.findLast((m) => notes.includes(m))
  return newest === undefined ? {} : { [newest]: NEW_NOTE_WEIGHT }
}
