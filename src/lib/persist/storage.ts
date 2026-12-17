/**
 * localStorage-backed persistence, exposed through TanStack Query so that swapping in a
 * real backend later (Phase 3) only changes the query/mutation functions.
 */
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { CLEFS, DEFAULT_CONFIG, DEFAULT_RANGES, type Clef, type TestConfig } from '../test/config'
import { configKey } from '../test/config'
import type { TestResult } from '../test/scoring'
import { nameToMidi, setMiddleCOctave } from '../music/notes'

export const THEMES = [
  { id: 'midnight', label: 'midnight' },
  { id: 'ivory', label: 'ivory' },
  { id: 'moss', label: 'moss' },
] as const
export type ThemeId = (typeof THEMES)[number]['id']

export interface SoundPrefs {
  /** Tones for notes from the computer keyboard and on-screen piano. */
  tones: boolean
  /** Tones for notes from a MIDI keyboard too (off: the keyboard makes its own sound). */
  midiTones: boolean
  /** Metronome in time/notes modes (rhythm mode always clicks). */
  metronome: boolean
  /** Tick on a correct step, buzz on an error. */
  feedback: boolean
  /** Space plays the current target. */
  hint: boolean
  volume: number
}

export interface Prefs {
  theme: ThemeId
  sound: SoundPrefs
  /** Test settings used when the URL doesn't specify them. low/high come from `ranges`. */
  config: Omit<TestConfig, 'low' | 'high'>
  /** Note range per clef, so switching clef doesn't leave you with an unreadable range. */
  ranges: Record<Clef, { low: number; high: number }>
  /** Learn mode: notes learned so far, per clef, in the order they were added. */
  learned: Record<Clef, number[]>
  /** Rhythm mode moves every note this many ms earlier (from timing calibration). */
  latencyMs: number
  /** How middle C is named: C4 (standard) or C3 (Yamaha style). */
  middleC: 3 | 4
  /** Semitones added to every MIDI note, so the keyboard's middle C arrives as 60 (octave shift, transpose). */
  keyShift: number
}

const PREFS_KEY = 'monkeypiano:prefs:v1'
const HISTORY_KEY = 'monkeypiano:history:v1'
const HISTORY_LIMIT = 500

export const DEFAULT_PREFS: Prefs = {
  theme: 'midnight',
  sound: { tones: true, midiTones: false, metronome: false, feedback: false, hint: true, volume: 0.7 },
  config: (({ low: _l, high: _h, ...rest }) => rest)(DEFAULT_CONFIG),
  ranges: Object.fromEntries(
    CLEFS.map((c) => [c, { low: nameToMidi(DEFAULT_RANGES[c].low)!, high: nameToMidi(DEFAULT_RANGES[c].high)! }]),
  ) as Prefs['ranges'],
  learned: { treble: [], bass: [], grand: [] },
  latencyMs: 0,
  middleC: 4,
  keyShift: 0,
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function loadPrefs(): Prefs {
  const stored = readJson<Partial<Prefs>>(PREFS_KEY)
  return {
    ...DEFAULT_PREFS,
    ...stored,
    config: { ...DEFAULT_PREFS.config, ...stored?.config },
    sound: { ...DEFAULT_PREFS.sound, ...stored?.sound },
    ranges: { ...DEFAULT_PREFS.ranges, ...stored?.ranges },
    learned: { ...DEFAULT_PREFS.learned, ...stored?.learned },
  }
}

export function loadHistory(): TestResult[] {
  return readJson<TestResult[]>(HISTORY_KEY) ?? []
}

export const prefsQuery = queryOptions({
  queryKey: ['prefs'],
  queryFn: async () => loadPrefs(),
  staleTime: Infinity,
})

export const historyQuery = queryOptions({
  queryKey: ['history'],
  queryFn: async () => loadHistory(),
  staleTime: Infinity,
})

export function useSavePrefs() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: Partial<Prefs>) => {
      const next = { ...loadPrefs(), ...patch }
      localStorage.setItem(PREFS_KEY, JSON.stringify(next))
      return next
    },
    onSuccess: (next) => {
      // Before the re-render, so every name on screen updates in the same pass.
      setMiddleCOctave(next.middleC)
      qc.setQueryData(prefsQuery.queryKey, next)
    },
  })
}

export function saveResult(result: TestResult): TestResult[] {
  const next = [result, ...loadHistory()].slice(0, HISTORY_LIMIT)
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
  return next
}

export function useSaveResult() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (r: TestResult) => saveResult(r),
    onSuccess: (next) => qc.setQueryData(historyQuery.queryKey, next),
  })
}

export function useClearHistory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      localStorage.removeItem(HISTORY_KEY)
      return [] as TestResult[]
    },
    onSuccess: (next) => qc.setQueryData(historyQuery.queryKey, next),
  })
}

/** What a personal best is measured by: on-time % for rhythm tests, NPM otherwise. */
export const pbScore = (r: TestResult): number => (r.timing ? r.timing.onTimePct : r.npm)
export const pbUnit = (r: TestResult): string => (r.timing ? '% on time' : 'npm')

/** Best result per config key (mode + length + clef + practice type). */
export function personalBests(history: TestResult[]): Map<string, TestResult> {
  const best = new Map<string, TestResult>()
  for (const r of history) {
    const k = configKey(r.config)
    const cur = best.get(k)
    if (!cur || pbScore(r) > pbScore(cur)) best.set(k, r)
  }
  return best
}
