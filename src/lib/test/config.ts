import type { KeyName } from '../music/keys'
import { nameToMidi, type Midi } from '../music/notes'

export const MODES = ['time', 'count', 'rhythm'] as const
export const DURATIONS = [15, 30, 60] as const
export const COUNTS = [25, 50, 100] as const
export const CLEFS = ['treble', 'bass', 'grand'] as const
export const OCTAVE_MODES = ['exact', 'any'] as const
export const CHORD_SIZES = [1, 2, 3] as const
export const ON_ERROR = ['stop', 'advance'] as const
export const NAMES = ['off', 'hesitate', 'always'] as const
export const BPM_MIN = 30
export const BPM_MAX = 240

export type Mode = (typeof MODES)[number]
export type Duration = (typeof DURATIONS)[number]
export type Count = (typeof COUNTS)[number]
export type Clef = (typeof CLEFS)[number]
export type OctaveMode = (typeof OCTAVE_MODES)[number]
export type ChordSize = (typeof CHORD_SIZES)[number]
export type OnError = (typeof ON_ERROR)[number]
export type Names = (typeof NAMES)[number]

/** Everything that defines a test. Fully resolved: no optional fields. */
export interface TestConfig {
  mode: Mode
  duration: Duration
  count: Count
  clef: Clef
  low: Midi
  high: Midi
  accidentals: boolean
  octave: OctaveMode
  key: KeyName
  /** Notes per step; 2–3 means chords (two hands on the grand staff). */
  chordSize: ChordSize
  /** Wrong note: keep the caret on the note, or mark it missed and move on. Rhythm mode always moves on. */
  onError: OnError
  /** Weight note choice toward notes that were weak in recent history. */
  smart: boolean
  /** Tempo for rhythm mode and the metronome. */
  bpm: number
  /** Note-name helper above the notes: never, after hesitating / a wrong note, or always. */
  names: Names
  /** Learn mode: start with a few landmark notes and add one each time you get them all right. */
  learn: boolean
}

/** Where a fresh install starts for each clef. */
export const DEFAULT_RANGES: Record<Clef, { low: string; high: string }> = {
  treble: { low: 'C4', high: 'C5' },
  bass: { low: 'C3', high: 'C4' },
  grand: { low: 'C3', high: 'C5' },
}

/** One-click ranges per clef, for drilling one part of the staff. */
export const RANGE_PRESETS: Record<Clef, { label: string; low: string; high: string }[]> = {
  treble: [
    { label: 'middle C up', low: 'C4', high: 'C5' },
    { label: 'staff', low: 'E4', high: 'F5' },
    { label: 'above staff', low: 'G5', high: 'C6' },
    { label: 'ledger lines', low: 'A3', high: 'C6' },
  ],
  bass: [
    { label: 'middle C down', low: 'C3', high: 'C4' },
    { label: 'staff', low: 'G2', high: 'A3' },
    { label: 'below staff', low: 'C2', high: 'F2' },
    { label: 'ledger lines', low: 'C2', high: 'E4' },
  ],
  grand: [
    { label: 'middle C', low: 'F3', high: 'G4' },
    { label: 'both staves', low: 'G2', high: 'F5' },
    { label: 'ledger lines', low: 'C2', high: 'C6' },
  ],
}

export const DEFAULT_CONFIG: TestConfig = {
  mode: 'time',
  duration: 30,
  count: 50,
  clef: 'treble',
  low: nameToMidi(DEFAULT_RANGES.treble.low)!,
  high: nameToMidi(DEFAULT_RANGES.treble.high)!,
  accidentals: false,
  octave: 'exact',
  key: 'C',
  chordSize: 1,
  onError: 'stop',
  smart: false,
  bpm: 60,
  names: 'hesitate',
  learn: false,
}

/** How long the current note may go unplayed before its name appears (names = hesitate). */
export const HESITATE_MS = 2000

/** Notes per staff line ("words per line" in Monkeytype terms). */
export const NOTES_PER_LINE = 12

/** Grand staff split point: middle C and above go on the treble staff. */
export const GRAND_SPLIT: Midi = 60

/** Rhythm mode: clicks before step 0 is due (one bar). The first note played starts them. */
export const COUNT_IN_BEATS = 4

/** Window in which all notes of a chord must be struck. */
export const CHORD_WINDOW_MS = 300

export type Practice = 'notes' | 'chords' | 'rhythm'
export const practiceOf = (c: Pick<TestConfig, 'mode'> & Partial<TestConfig>): Practice =>
  c.mode === 'rhythm' ? 'rhythm' : (c.chordSize ?? 1) > 1 ? 'chords' : 'notes'

const lengthLabel = (c: TestConfig) =>
  c.mode === 'time' ? `${c.duration}s` : c.mode === 'rhythm' ? `${c.count}n@${c.bpm ?? DEFAULT_CONFIG.bpm}` : `${c.count}n`

/**
 * Groups results that are comparable for personal bests: mode, length, clef and practice type.
 * Range, key, accidentals and octave strictness deliberately don't split bests. Rhythm includes
 * the tempo, since that's what sets its difficulty. Tests with note names always visible are
 * reading-with-help, and learn-mode tests use only a few notes, so each gets its own group.
 */
export function configKey(c: TestConfig): string {
  return `${c.mode}-${lengthLabel(c)}-${c.clef}-${practiceOf(c)}${c.names === 'always' ? '-names' : ''}${c.learn ? '-learn' : ''}`
}

export function describeConfig(c: TestConfig): string {
  const practice = practiceOf(c)
  const extra =
    (practice === 'chords' ? ' · chords' : '') + (c.names === 'always' ? ' · with names' : '') + (c.learn ? ' · learn mode' : '')
  if (c.mode === 'time') return `time ${c.duration}s · ${c.clef}${extra}`
  if (c.mode === 'rhythm') return `rhythm ${c.count} @ ${c.bpm ?? DEFAULT_CONFIG.bpm} bpm · ${c.clef}${extra}`
  return `${c.count} notes · ${c.clef}${extra}`
}

/** The test screen's title: what you're about to read, in one line. */
export function testTitle(c: TestConfig): string {
  const length =
    c.mode === 'time' ? `${c.duration} seconds` : c.mode === 'rhythm' ? `${c.count} notes at ${c.bpm} bpm` : `${c.count} notes`
  const parts = [length, c.clef === 'grand' ? 'grand staff' : `${c.clef} clef`, `${c.key} major`]
  if (c.chordSize > 1) parts.push(`${c.chordSize}-note chords`)
  return parts.join(' · ')
}
