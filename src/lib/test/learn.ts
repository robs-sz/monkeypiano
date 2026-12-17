/**
 * Learn mode: start with a few landmark notes and add one note at a time. A note is added after
 * a test in which every note you're learning came up often enough and was read right nearly
 * every time. Pure, so the rules are easy to test and tune.
 */
import { isBlackKey, nameToMidi, type Midi } from '../music/notes'
import type { Clef } from './config'
import { missScore, type NoteStat } from './scoring'

/** Landmarks to read every other note from: middle C, treble G, bass F and the Cs around them. */
export const LANDMARKS: Record<Clef, Midi[]> = {
  treble: ['C4', 'G4', 'C5'].map((n) => nameToMidi(n)!),
  bass: ['C3', 'F3', 'C4'].map((n) => nameToMidi(n)!),
  grand: ['F3', 'C4', 'G4'].map((n) => nameToMidi(n)!),
}

/** Fewest notes a learn-mode test uses. */
export const LEARN_MIN = 3
/** Every note must come up this many times in the test… */
export const LEARN_MIN_SEEN = 3
/** …and be read right this often (a name shown after a pause counts as half a miss). */
export const LEARN_TARGET = 0.9
/** The newest note comes up this many times as often as the others. */
export const NEW_NOTE_WEIGHT = 3

/** Line-or-space position on the staff (a sharp or flat sits on its natural's position). */
const LETTER_OF_PC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]
const staffPos = (m: Midi) => Math.floor(m / 12) * 7 + LETTER_OF_PC[m % 12]!

/**
 * The note to add next: the one fewest staff steps from the notes already known, naturals
 * before sharps and flats, the lower one on a tie. Null when the whole pool is known.
 */
export function nextNote(pool: Midi[], known: Midi[]): Midi | null {
  const rest = pool.filter((m) => !known.includes(m))
  if (rest.length === 0) return null
  const centre = staffPos(pool[Math.floor(pool.length / 2)]!)
  const steps = (m: Midi) =>
    known.length ? Math.min(...known.map((k) => Math.abs(staffPos(k) - staffPos(m)))) : Math.abs(staffPos(m) - centre)
  const distance = (m: Midi) => (isBlackKey(m) ? 1000 : 0) + steps(m)
  return rest.reduce((best, m) => (distance(m) < distance(best) ? m : best))
}

/** The notes a learn-mode test uses: the learned ones and the landmarks in the pool, at least LEARN_MIN. */
export function learnNotes(pool: Midi[], learned: Midi[], clef: Clef): Midi[] {
  const notes = pool.filter((m) => learned.includes(m) || LANDMARKS[clef].includes(m))
  while (notes.length < LEARN_MIN) {
    const next = nextNote(pool, notes)
    if (next === null) break
    notes.push(next)
  }
  return notes.sort((a, b) => a - b)
}

/** Did this test earn a new note? Never with note names always on: that isn't reading. */
export function passedLearnTest(noteStats: NoteStat[], notes: Midi[], namesAlways: boolean): boolean {
  if (namesAlways) return false
  return notes.every((m) => {
    const n = noteStats.find((s) => s.midi === m)
    return !!n && n.seen >= LEARN_MIN_SEEN && 1 - missScore(n) / n.seen >= LEARN_TARGET
  })
}

/** Pick weights for a learn-mode test: the newest learned note comes up more often. */
export function learnWeights(learned: Midi[], notes: Midi[]): Record<Midi, number> {
  const newest = learned.findLast((m) => notes.includes(m))
  return newest === undefined ? {} : { [newest]: NEW_NOTE_WEIGHT }
}
