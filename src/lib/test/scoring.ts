import type { Midi } from '../music/notes'
import type { TestConfig } from './config'
import { elapsedMs, type PlayEvent, type TestState } from './engine'

export interface SecondSample {
  /** 1-based second. */
  s: number
  /** Running average of correct notes per minute up to this second. */
  npm: number
  /** All notes (correct + wrong) played in this second, scaled to per minute. */
  raw: number
  errors: number
}

export interface NoteStat {
  midi: Midi
  /** Times this note was the target and got at least one attempt. */
  seen: number
  errors: number
  /** Times its name had to be shown after hesitating (absent in results saved before this existed). */
  reveals?: number
  /** Mean ms from the previous correct note to hitting this one (null if never timed). */
  avgMs: number | null
}

/** A name shown after hesitating counts as half a miss when ranking weak notes. */
export const REVEAL_WEIGHT = 0.5
export const missScore = (n: Pick<NoteStat, 'errors' | 'reveals'>) => n.errors + REVEAL_WEIGHT * (n.reveals ?? 0)

/** Rhythm mode only. */
export interface TimingStats {
  /** Offset per step in ms (null = missed). Results saved before the count-in leave out step 0. */
  offsets: (number | null)[]
  /** Mean absolute offset of hits. */
  meanAbsMs: number
  /** Mean signed offset: negative = rushing, positive = dragging. */
  biasMs: number
  /** Share of steps hit within ±ON_TIME_MS. */
  onTimePct: number
  hits: number
  misses: number
}

export const ON_TIME_MS = 75

export interface TestStats {
  npm: number
  rawNpm: number
  accuracy: number
  correct: number
  errors: number
  durationSec: number
  perSecond: SecondSample[]
  noteStats: NoteStat[]
  weakest: NoteStat[]
  timing?: TimingStats
}

export interface TestResult extends TestStats {
  id: string
  date: number
  config: TestConfig
  /** Learn mode: the notes this test used, the note it unlocked (if any) and how many the range has. */
  learn?: { notes: Midi[]; added: Midi | null; total: number }
}

const round1 = (n: number) => Math.round(n * 10) / 10

export function computeStats(state: TestState): TestStats {
  const events = state.events
  const correct = events.filter((e) => e.correct).length
  const errors = events.length - correct
  const elapsed = Math.max(elapsedMs(state, state.endedAt ?? state.startedAt ?? 0), 1000)
  const minutes = elapsed / 60000

  return {
    npm: round1(correct / minutes),
    rawNpm: round1(events.length / minutes),
    accuracy: events.length === 0 ? 0 : round1((correct / events.length) * 100),
    correct,
    errors,
    durationSec: round1(elapsed / 1000),
    perSecond: perSecond(events, elapsed),
    ...noteStatsOf(events, state.revealed.map((i) => state.steps[i]!.notes.map((n) => n.midi))),
    ...(state.config.mode === 'rhythm' ? { timing: timingOf(state) } : {}),
  }
}

export function timingOf(state: TestState): TimingStats {
  const offsets: (number | null)[] = []
  for (let i = 0; i < state.outcomes.length; i++) {
    const hit = state.events.find((e) => e.index === i && e.correct)
    offsets.push(hit?.offset ?? null)
  }
  const hits = offsets.filter((o): o is number => o !== null)
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
  return {
    offsets,
    meanAbsMs: Math.round(mean(hits.map(Math.abs))),
    biasMs: Math.round(mean(hits)),
    onTimePct: offsets.length ? round1((hits.filter((o) => Math.abs(o) <= ON_TIME_MS).length / offsets.length) * 100) : 0,
    hits: hits.length,
    misses: offsets.length - hits.length,
  }
}

export function perSecond(events: PlayEvent[], elapsed: number): SecondSample[] {
  const seconds = Math.max(1, Math.ceil(elapsed / 1000))
  const out: SecondSample[] = []
  let cumCorrect = 0
  let i = 0
  for (let s = 1; s <= seconds; s++) {
    const end = s === seconds ? Infinity : s * 1000
    let all = 0
    let errs = 0
    while (i < events.length && events[i]!.t < end) {
      all++
      if (events[i]!.correct) cumCorrect++
      else errs++
      i++
    }
    const window = Math.min(s * 1000, elapsed) // last bucket may be partial
    const bucket = window - (s - 1) * 1000
    out.push({
      s,
      npm: round1(cumCorrect / (window / 60000)),
      raw: round1(all / (Math.max(bucket, 1) / 60000)),
      errors: errs,
    })
  }
  return out
}

/** Per-pitch accuracy and reaction time, plus the five weakest notes. */
export function noteStatsOf(events: PlayEvent[], revealed: Midi[][] = []): Pick<TestStats, 'noteStats' | 'weakest'> {
  const byMidi = new Map<Midi, { seen: Set<number>; errors: number; reveals: number; times: number[] }>()
  let lastCorrectT: number | null = null
  for (const e of events) {
    // Chords: every note of the step shares the step's outcome and time.
    for (const midi of e.expected) {
      let rec = byMidi.get(midi)
      if (!rec) byMidi.set(midi, (rec = { seen: new Set(), errors: 0, reveals: 0, times: [] }))
      rec.seen.add(e.index)
      if (!e.correct) rec.errors++
      // The very first correct note starts the clock, so it has no reaction time.
      else if (lastCorrectT !== null) rec.times.push(e.t - lastCorrectT)
    }
    if (e.correct) lastCorrectT = e.t
  }
  for (const step of revealed) {
    for (const midi of step) {
      let rec = byMidi.get(midi)
      if (!rec) byMidi.set(midi, (rec = { seen: new Set(), errors: 0, reveals: 0, times: [] }))
      rec.reveals++
    }
  }
  const noteStats: NoteStat[] = [...byMidi.entries()]
    .map(([midi, r]) => ({
      midi,
      seen: Math.max(r.seen.size, 1),
      errors: r.errors,
      reveals: r.reveals,
      avgMs: r.times.length ? Math.round(r.times.reduce((a, b) => a + b, 0) / r.times.length) : null,
    }))
    .sort((a, b) => a.midi - b.midi)

  return { noteStats, weakest: rankWeakest(noteStats) }
}

/** Misses (names shown count half) per time seen, plus slowness. */
export const weakness = (n: NoteStat) => missScore(n) / Math.max(n.seen, 1) + (n.avgMs ?? 0) / 5000

export function rankWeakest(noteStats: NoteStat[], count = 5): NoteStat[] {
  return [...noteStats]
    .filter((n) => missScore(n) > 0 || n.avgMs !== null)
    .sort((a, b) => weakness(b) - weakness(a))
    .slice(0, count)
}
