/** Major key signatures: which letters are altered, and how each pitch is spelled in the key. */
import { LETTERS, pitchClass, type Letter, type Midi, type Spelling, type Target } from './notes'

/** Circle-of-fifths order; index − 7 = number of sharps (positive) or flats (negative). */
export const KEYS = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'] as const
export type KeyName = (typeof KEYS)[number]

const SHARP_ORDER: Letter[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
const LETTER_PC: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11]
const SPELLING_OF: Record<-1 | 0 | 1, Spelling> = { [-1]: 'flat', 0: 'natural', 1: 'sharp' }

export const fifthsOf = (key: KeyName): number => KEYS.indexOf(key) - 7

/** Accidental the key signature applies to each letter. */
export function keyAccidentals(key: KeyName): Record<Letter, -1 | 0 | 1> {
  const fifths = fifthsOf(key)
  const out = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 } as Record<Letter, -1 | 0 | 1>
  const order = fifths >= 0 ? SHARP_ORDER : [...SHARP_ORDER].reverse()
  for (let i = 0; i < Math.abs(fifths); i++) out[order[i]!] = fifths > 0 ? 1 : -1
  return out
}

/** Pitch class → spelling for the seven scale degrees of the key. */
export function scaleSpellings(key: KeyName): Map<number, Spelling> {
  const tonicLetter = key[0] as Letter
  const tonicPc = pitchClass(LETTER_PC[tonicLetter] + (key[1] === '#' ? 1 : key[1] === 'b' ? -1 : 0))
  const start = LETTERS.indexOf(tonicLetter)
  const map = new Map<number, Spelling>()
  MAJOR_STEPS.forEach((step, i) => {
    const letter = LETTERS[(start + i) % 7]!
    const pc = pitchClass(tonicPc + step)
    let acc = pc - LETTER_PC[letter]
    if (acc > 6) acc -= 12
    if (acc < -6) acc += 12
    map.set(pc, SPELLING_OF[acc as -1 | 0 | 1])
  })
  return map
}

export const isDiatonic = (midi: Midi, key: KeyName): boolean => scaleSpellings(key).has(pitchClass(midi))

/**
 * Spells a pitch for the key: scale notes as the key spells them; other black keys get a
 * sharp or flat from `coin` (0..1); other white keys stay natural (shown with ♮ if the key alters them).
 */
export function spellInKey(midi: Midi, key: KeyName, coin: number): Target {
  const s = scaleSpellings(key).get(pitchClass(midi))
  if (s) return { midi, spelling: s }
  if ([1, 3, 6, 8, 10].includes(pitchClass(midi))) return { midi, spelling: coin < 0.5 ? 'sharp' : 'flat' }
  return { midi, spelling: 'natural' }
}
