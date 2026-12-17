/**
 * Smart practice: turns recent results into pick weights for the note generator, so weak
 * notes come up more often. Pure, so it is easy to test and tune.
 */
import type { Midi } from '../music/notes'
import { missScore, type NoteStat, type TestResult } from './scoring'

/** How many recent tests to learn from. */
export const SMART_HISTORY = 30
/** Weight of the weakest note relative to a note with no problems (weight 1). */
export const SMART_MAX_WEIGHT = 5

/** Per-note totals over the recent tests smart practice learns from (also shown on History). */
export function recentNoteStats(history: TestResult[]): NoteStat[] {
  const agg = new Map<Midi, { seen: number; errors: number; reveals: number; ms: number; timed: number }>()
  for (const r of history.slice(0, SMART_HISTORY)) {
    for (const n of r.noteStats) {
      const a = agg.get(n.midi) ?? { seen: 0, errors: 0, reveals: 0, ms: 0, timed: 0 }
      a.seen += n.seen
      a.errors += n.errors
      a.reveals += n.reveals ?? 0
      if (n.avgMs !== null) {
        a.ms += n.avgMs * n.seen
        a.timed += n.seen
      }
      agg.set(n.midi, a)
    }
  }
  return [...agg.entries()]
    .map(([midi, a]) => ({ midi, seen: a.seen, errors: a.errors, reveals: a.reveals, avgMs: a.timed ? Math.round(a.ms / a.timed) : null }))
    .sort((x, y) => x.midi - y.midi)
}

export function smartWeights(history: TestResult[]): Record<Midi, number> {
  const agg = new Map(
    recentNoteStats(history).map((n) => [
      n.midi,
      { seen: n.seen, errors: missScore(n), ms: (n.avgMs ?? 0) * n.seen, timed: n.avgMs === null ? 0 : n.seen },
    ]),
  )
  if (agg.size === 0) return {}
  const avgMs = (a: { ms: number; timed: number }) => (a.timed ? a.ms / a.timed : 0)
  const overallMs = [...agg.values()].reduce((s, a) => s + avgMs(a), 0) / agg.size || 1
  // Smoothed error rate (so one miss on a rarely seen note doesn't dominate; a name shown after
  // hesitating counts as half a miss) plus relative slowness.
  const scores = new Map<Midi, number>()
  for (const [midi, a] of agg) {
    const errRate = (a.errors + 0.5) / (a.seen + 2)
    const slowness = Math.max(0, avgMs(a) / overallMs - 1)
    scores.set(midi, errRate + 0.5 * slowness)
  }
  const values = [...scores.values()]
  const min = Math.min(...values)
  const max = Math.max(...values)
  const out: Record<Midi, number> = {}
  for (const [midi, score] of scores) {
    out[midi] = max === min ? 1 : 1 + ((score - min) / (max - min)) * (SMART_MAX_WEIGHT - 1)
  }
  return out
}
