/**
 * Pitch helpers. Notes are MIDI numbers everywhere in the app (60 = C4 = middle C);
 * spelling (sharp/flat) only matters when rendering, so it travels alongside the number.
 */

export type Midi = number
export type Spelling = 'natural' | 'sharp' | 'flat'

/** A note to be read: its pitch plus how it is written on the staff. */
export interface Target {
  midi: Midi
  spelling: Spelling
}

export const MIDI_MIN = 21 // A0
export const MIDI_MAX = 108 // C8

const LETTER_TO_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
export type Letter = (typeof LETTERS)[number]

export const pitchClass = (midi: Midi): number => ((midi % 12) + 12) % 12
export const octaveOf = (midi: Midi): number => Math.floor(midi / 12) - 1
export const isBlackKey = (midi: Midi): boolean => [1, 3, 6, 8, 10].includes(pitchClass(midi))

export const ACC_OF: Record<Spelling, -1 | 0 | 1> = { flat: -1, natural: 0, sharp: 1 }

/**
 * How a note is written: letter, accidental and the octave of the *letter*
 * (B#3 is MIDI 60, Cb5 is MIDI 71). A natural spelling of a black key falls back to sharp.
 */
export function spell(t: Target): { letter: Letter; acc: -1 | 0 | 1; octave: number } {
  let acc = ACC_OF[t.spelling]
  if (acc === 0 && isBlackKey(t.midi)) acc = 1
  const letterMidi = t.midi - acc
  const letter = LETTERS.find((l) => LETTER_TO_PC[l] === pitchClass(letterMidi))
  if (!letter) throw new Error(`Cannot spell MIDI ${t.midi} as ${t.spelling}`)
  return { letter, acc, octave: octaveOf(letterMidi) }
}

const ACC_TEXT = { [-1]: 'b', 0: '', 1: '#' } as const

/**
 * Octave number shown for middle C. Standard (scientific) naming calls it C4; Yamaha and some
 * keyboard manuals call the same key C3. Display only: URLs and stored data use `noteId`.
 */
let middleCOctave: 3 | 4 = 4
export const setMiddleCOctave = (o: 3 | 4) => {
  middleCOctave = o
}
/** An octave number as shown to the player (see `setMiddleCOctave`). */
export const displayOctave = (octave: number) => octave + middleCOctave - 4

/** Standard name, independent of display settings: "C4" is middle C. For URLs and data. */
export function noteId(midi: Midi): string {
  const s = spell({ midi, spelling: isBlackKey(midi) ? 'sharp' : 'natural' })
  return `${s.letter}${ACC_TEXT[s.acc]}${s.octave}`
}

/** Display name: "C4", "F#3", "Bb5", "E#4". Black keys default to sharps unless spelled otherwise. */
export function midiToName(midi: Midi, spelling: Spelling = 'sharp'): string {
  return targetName({ midi, spelling: isBlackKey(midi) ? spelling : 'natural' })
}

export const targetName = (t: Target): string => {
  const s = spell(t)
  return `${s.letter}${ACC_TEXT[s.acc]}${displayOctave(s.octave)}`
}

/** Parses "C4", "c#3", "Bb5", "F♯2". Returns null for anything invalid or outside A0–C8. */
export function nameToMidi(name: string): Midi | null {
  const m = /^([A-Ga-g])([#♯b♭]?)(-?\d)$/.exec(name.trim()) // taste-skill-ignore: parses typed note names
  if (!m) return null
  const [, letter, acc, oct] = m
  let pc = LETTER_TO_PC[letter!.toUpperCase()]!
  if (acc === '#' || acc === '♯') pc += 1 // taste-skill-ignore: parses typed note names
  if (acc === 'b' || acc === '♭') pc -= 1 // taste-skill-ignore: parses typed note names
  const midi = (Number(oct) + 1) * 12 + pc
  return midi >= MIDI_MIN && midi <= MIDI_MAX ? midi : null
}

/**
 * VexFlow key string for a target, e.g. "c/4", "c#/4", "db/4", "b#/3".
 * The accidental glyph itself is added separately (see `accidentalGlyph`).
 */
export function toVexKey(t: Target): string {
  const s = spell(t)
  return `${s.letter.toLowerCase()}${ACC_TEXT[s.acc]}/${s.octave}`
}

/**
 * The accidental to print, given the key signature's accidental for this letter.
 * Each note shows its own accidental (there are no bar lines, so nothing carries over):
 * none when the key already implies it, a natural sign when cancelling the key.
 */
export function accidentalGlyph(t: Target, keyAcc: -1 | 0 | 1 = 0): '#' | 'b' | 'n' | null {
  const { acc } = spell(t)
  if (acc === keyAcc) return null
  return acc === 1 ? '#' : acc === -1 ? 'b' : 'n'
}

/** Whether a played MIDI note satisfies the target under the octave strictness setting. */
export function matches(target: Midi, played: Midi, octave: 'exact' | 'any'): boolean {
  return octave === 'exact' ? target === played : pitchClass(target) === pitchClass(played)
}

/** Inclusive list of MIDI numbers in [low, high], optionally white keys only. */
export function notesInRange(low: Midi, high: Midi, accidentals: boolean): Midi[] {
  const out: Midi[] = []
  for (let m = Math.max(low, MIDI_MIN); m <= Math.min(high, MIDI_MAX); m++) {
    if (accidentals || !isBlackKey(m)) out.push(m)
  }
  return out
}
