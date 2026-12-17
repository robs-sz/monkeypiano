/** Type-safe search params for the test route, so a test setup is shareable as a URL. */
import { z } from 'zod'
import { nameToMidi, noteId } from '../music/notes'
import type { Prefs } from '../persist/storage'
import { KEYS } from '../music/keys'
import { BPM_MAX, BPM_MIN, CHORD_SIZES, CLEFS, COUNTS, DURATIONS, MODES, NAMES, OCTAVE_MODES, ON_ERROR, type TestConfig } from './config'

const literalUnion = <T extends readonly number[]>(values: T) =>
  z.coerce.number().refine((n): n is T[number] => values.includes(n))

const noteName = z.string().refine((s) => nameToMidi(s) !== null)

const bool = z.union([z.boolean(), z.enum(['true', 'false']).transform((s) => s === 'true')])

// Every field is optional and silently dropped when invalid: a bad URL still opens a test.
export const testSearchSchema = z.object({
  mode: z.enum(MODES).optional().catch(undefined),
  duration: literalUnion(DURATIONS).optional().catch(undefined),
  count: literalUnion(COUNTS).optional().catch(undefined),
  clef: z.enum(CLEFS).optional().catch(undefined),
  low: noteName.optional().catch(undefined),
  high: noteName.optional().catch(undefined),
  accidentals: bool.optional().catch(undefined),
  octave: z.enum(OCTAVE_MODES).optional().catch(undefined),
  key: z.enum(KEYS).optional().catch(undefined),
  chords: literalUnion(CHORD_SIZES).optional().catch(undefined),
  onError: z.enum(ON_ERROR).optional().catch(undefined),
  smart: bool.optional().catch(undefined),
  bpm: z.coerce.number().int().min(BPM_MIN).max(BPM_MAX).optional().catch(undefined),
  names: z.enum(NAMES).optional().catch(undefined),
  learn: bool.optional().catch(undefined),
})

export type TestSearch = z.infer<typeof testSearchSchema>

/** URL params win, then saved prefs. An inverted range is swapped. */
export function resolveConfig(search: TestSearch, prefs: Prefs): TestConfig {
  const base = prefs.config
  const clef = search.clef ?? base.clef
  let low = search.low ? nameToMidi(search.low)! : prefs.ranges[clef].low
  let high = search.high ? nameToMidi(search.high)! : prefs.ranges[clef].high
  if (low > high) [low, high] = [high, low]
  return {
    mode: search.mode ?? base.mode,
    duration: (search.duration ?? base.duration) as TestConfig['duration'],
    count: (search.count ?? base.count) as TestConfig['count'],
    clef,
    low,
    high,
    accidentals: search.accidentals ?? base.accidentals,
    octave: search.octave ?? base.octave,
    key: search.key ?? base.key,
    chordSize: (search.chords ?? base.chordSize) as TestConfig['chordSize'],
    onError: search.onError ?? base.onError,
    smart: search.smart ?? base.smart,
    bpm: search.bpm ?? base.bpm,
    names: search.names ?? base.names,
    learn: search.learn ?? base.learn,
  }
}

/** The full search for a config, e.g. for "share this test" links. */
export function configToSearch(c: TestConfig): Required<TestSearch> {
  return {
    mode: c.mode,
    duration: c.duration,
    count: c.count,
    clef: c.clef,
    low: noteId(c.low),
    high: noteId(c.high),
    accidentals: c.accidentals,
    octave: c.octave,
    key: c.key,
    chords: c.chordSize,
    onError: c.onError,
    smart: c.smart,
    bpm: c.bpm,
    names: c.names,
    learn: c.learn,
  }
}
