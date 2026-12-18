import type { Midi } from '../music/notes'
import type { TestConfig } from './config'
import { elapsedMs, type PlayEvent, type TestState } from './engine'

export interface SecondSample {
  s: number
  npm: number
  raw: number
  errors: number
}

export interface NoteStat {
  midi: Midi
  seen: number
  errors: number
  reveals?: number
  avgMs: number | null
}

export const REVEAL_WEIGHT = 0.5
export const missScore = (n: Pick<NoteStat, 'errors' | 'reveals'>) => n.errors + REVEAL_WEIGHT * (n.reveals ?? 0)

export interface TimingStats {
  offsets: (number | null)[]
  meanAbsMs: number
  biasMs: number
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
    const window = Math.min(s * 1000, elapsed)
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

export function noteStatsOf(events: PlayEvent[], revealed: Midi[][] = []): Pick<TestStats, 'noteStats' | 'weakest'> {
  const byMidi = new Map<Midi, { seen: Set<number>; errors: number; reveals: number; times: number[] }>()
  let lastCorrectT: number | null = null
  for (const e of events) {
    for (const midi of e.expected) {
      let rec = byMidi.get(midi)
      if (!rec) byMidi.set(midi, (rec = { seen: new Set(), errors: 0, reveals: 0, times: [] }))
      rec.seen.add(e.index)
      if (!e.correct) rec.errors++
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

export const weakness = (n: NoteStat) => missScore(n) / Math.max(n.seen, 1) + (n.avgMs ?? 0) / 5000

export function rankWeakest(noteStats: NoteStat[], count = 5): NoteStat[] {
  return [...noteStats]
    .filter((n) => missScore(n) > 0 || n.avgMs !== null)
    .sort((a, b) => weakness(b) - weakness(a))
    .slice(0, count)
}
