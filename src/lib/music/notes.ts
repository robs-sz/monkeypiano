export type Midi = number
export type Spelling = 'natural' | 'sharp' | 'flat'

export interface Target {
  midi: Midi
  spelling: Spelling
}

export const MIDI_MIN = 21
export const MIDI_MAX = 108

const LETTER_TO_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
export type Letter = (typeof LETTERS)[number]

export const pitchClass = (midi: Midi): number => ((midi % 12) + 12) % 12
export const octaveOf = (midi: Midi): number => Math.floor(midi / 12) - 1
export const isBlackKey = (midi: Midi): boolean => [1, 3, 6, 8, 10].includes(pitchClass(midi))

export const ACC_OF: Record<Spelling, -1 | 0 | 1> = { flat: -1, natural: 0, sharp: 1 }

export function spell(t: Target): { letter: Letter; acc: -1 | 0 | 1; octave: number } {
  let acc = ACC_OF[t.spelling]
  if (acc === 0 && isBlackKey(t.midi)) acc = 1
  const letterMidi = t.midi - acc
  const letter = LETTERS.find((l) => LETTER_TO_PC[l] === pitchClass(letterMidi))
  if (!letter) throw new Error(`Cannot spell MIDI ${t.midi} as ${t.spelling}`)
  return { letter, acc, octave: octaveOf(letterMidi) }
}

const ACC_TEXT = { [-1]: 'b', 0: '', 1: '#' } as const

let middleCOctave: 3 | 4 = 4
export const setMiddleCOctave = (o: 3 | 4) => {
  middleCOctave = o
}
export const displayOctave = (octave: number) => octave + middleCOctave - 4

export function noteId(midi: Midi): string {
  const s = spell({ midi, spelling: isBlackKey(midi) ? 'sharp' : 'natural' })
  return `${s.letter}${ACC_TEXT[s.acc]}${s.octave}`
}

export function midiToName(midi: Midi, spelling: Spelling = 'sharp'): string {
  return targetName({ midi, spelling: isBlackKey(midi) ? spelling : 'natural' })
}

export const targetName = (t: Target): string => {
  const s = spell(t)
  return `${s.letter}${ACC_TEXT[s.acc]}${displayOctave(s.octave)}`
}

export function nameToMidi(name: string): Midi | null {
  const m = /^([A-Ga-g])([#♯b♭]?)(-?\d)$/.exec(name.trim())
  if (!m) return null
  const [, letter, acc, oct] = m
  let pc = LETTER_TO_PC[letter!.toUpperCase()]!
  if (acc === '#' || acc === '♯') pc += 1
  if (acc === 'b' || acc === '♭') pc -= 1
  const midi = (Number(oct) + 1) * 12 + pc
  return midi >= MIDI_MIN && midi <= MIDI_MAX ? midi : null
}

export function toVexKey(t: Target): string {
  const s = spell(t)
  return `${s.letter.toLowerCase()}${ACC_TEXT[s.acc]}/${s.octave}`
}

export function accidentalGlyph(t: Target, keyAcc: -1 | 0 | 1 = 0): '#' | 'b' | 'n' | null {
  const { acc } = spell(t)
  if (acc === keyAcc) return null
  return acc === 1 ? '#' : acc === -1 ? 'b' : 'n'
}

export function matches(target: Midi, played: Midi, octave: 'exact' | 'any'): boolean {
  return octave === 'exact' ? target === played : pitchClass(target) === pitchClass(played)
}

export function notesInRange(low: Midi, high: Midi, accidentals: boolean): Midi[] {
  const out: Midi[] = []
  for (let m = Math.max(low, MIDI_MIN); m <= Math.min(high, MIDI_MAX); m++) {
    if (accidentals || !isBlackKey(m)) out.push(m)
  }
  return out
}
