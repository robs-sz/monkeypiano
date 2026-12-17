/**
 * The test state machine. Pure: every transition takes the previous state and a timestamp
 * and returns a new state, so it is trivially unit-testable and replayable.
 *
 *   ready ──first note──▶ running ──time up / last step──▶ finished
 *
 * A step is one note or a chord. A chord counts once all its notes are struck within
 * CHORD_WINDOW_MS of each other. Note-offs are never needed.
 *
 * Rhythm mode: the first note starts a one-bar count-in (it isn't scored) and beat 0 falls
 * right after it; step i is due on beat i. A correct step within half a beat of its due time is
 * a hit (with its timing offset); a step nobody hits in time is a miss and the caret moves on
 * by itself.
 */
import { generateSteps, type GenerateOptions, type Step } from '../music/generate'
import { matches, type Midi } from '../music/notes'
import { CHORD_WINDOW_MS, COUNT_IN_BEATS, NOTES_PER_LINE, type TestConfig } from './config'

export type Status = 'ready' | 'running' | 'finished'
export type Outcome = 'hit' | 'miss'

export interface PlayEvent {
  /** ms since the test started (the first played note is t = 0). */
  t: number
  /** Index of the step that was current. */
  index: number
  expected: Midi[]
  /** The note played; null for a rhythm-mode step that ran out of time. */
  played: Midi | null
  correct: boolean
  /** Rhythm mode, hits only: ms after (+) or before (−) the beat. */
  offset?: number
}

export interface TestState {
  config: TestConfig
  status: Status
  steps: Step[]
  /** Index of the current step (the caret). */
  index: number
  /** Outcome of every step before `index`. */
  outcomes: Outcome[]
  rng: number
  weights?: Record<number, number>
  /** Learn mode: the notes unlocked so far (the only ones asked for). */
  only?: Midi[]
  /** When beat 0 / the clock starts. In rhythm mode this is after the count-in, so in the future at first. */
  startedAt: number | null
  endedAt: number | null
  events: PlayEvent[]
  correct: number
  errors: number
  /** Notes of the current chord struck so far (index into the step's notes, and when). */
  pending: { note: number; t: number }[]
  /** Last wrong note; `seq` changes on every error so the UI can re-trigger its flash. */
  lastError: { index: number; played: Midi; seq: number; t: number } | null
  /** Steps whose note-name helper appeared because the player hesitated. */
  revealed: number[]
}

/** In time mode keep at least this many steps ahead of the caret. */
const TIME_MODE_BUFFER = NOTES_PER_LINE * 3

function genOpts(c: TestConfig, weights?: Record<number, number>, only?: Midi[]): GenerateOptions {
  return {
    low: c.low,
    high: c.high,
    accidentals: c.accidentals,
    key: c.key,
    chordSize: c.chordSize,
    twoHands: c.clef === 'grand',
    weights,
    only,
  }
}

export const isFixedLength = (c: TestConfig) => c.mode === 'count' || c.mode === 'rhythm'
export const beatMs = (c: TestConfig) => 60000 / c.bpm

export function createTest(config: TestConfig, seed: number, weights?: Record<number, number>, only?: Midi[]): TestState {
  const n = isFixedLength(config) ? config.count : TIME_MODE_BUFFER
  const { steps, rng } = generateSteps(genOpts(config, weights, only), n, seed)
  return {
    config,
    status: 'ready',
    steps,
    index: 0,
    outcomes: [],
    rng,
    weights,
    only,
    startedAt: null,
    endedAt: null,
    events: [],
    correct: 0,
    errors: 0,
    pending: [],
    lastError: null,
    revealed: [],
  }
}

/** Records that the current step's name had to be shown after a pause (once per step, while running). */
export function revealName(s: TestState): TestState {
  if (s.status !== 'running' || s.revealed.includes(s.index)) return s
  return { ...s, revealed: [...s.revealed, s.index] }
}

export function elapsedMs(s: TestState, now: number): number {
  if (s.startedAt === null) return 0
  return Math.max(0, (s.endedAt ?? now) - s.startedAt)
}

/** Moves the caret past the current step. `t` is relative to the start. */
function advance(s: TestState, outcome: Outcome, t: number): TestState {
  const index = s.index + 1
  let { steps, rng } = s
  if (s.config.mode === 'time' && steps.length - index < TIME_MODE_BUFFER) {
    const more = generateSteps(genOpts(s.config, s.weights, s.only), NOTES_PER_LINE, rng, steps.at(-1) ?? null)
    steps = [...steps, ...more.steps]
    rng = more.rng
  }
  const done = isFixedLength(s.config) && index >= s.config.count
  return {
    ...s,
    steps,
    rng,
    index,
    outcomes: [...s.outcomes, outcome],
    pending: [],
    status: done ? 'finished' : 'running',
    endedAt: done ? s.startedAt! + t : null,
  }
}

/**
 * Advances the clock: ends a time-mode test once its duration has passed, and in rhythm mode
 * marks steps whose window has closed as missed. Call on a timer and before each note.
 */
export function tick(s: TestState, now: number): TestState {
  if (s.status !== 'running' || s.startedAt === null) return s
  if (s.config.mode === 'time') {
    const end = s.startedAt + s.config.duration * 1000
    return now < end ? s : { ...s, status: 'finished', endedAt: end }
  }
  if (s.config.mode !== 'rhythm') return s
  const beat = beatMs(s.config)
  let next = s
  while (next.status === 'running') {
    const closes = next.index * beat + beat / 2
    if (now - next.startedAt! <= closes) break
    const miss: PlayEvent = {
      t: closes,
      index: next.index,
      expected: next.steps[next.index]!.notes.map((n) => n.midi),
      played: null,
      correct: false,
    }
    next = advance({ ...next, events: [...next.events, miss], errors: next.errors + 1 }, 'miss', closes)
  }
  return next
}

export function playNote(prev: TestState, played: Midi, now: number): TestState {
  let s = tick(prev, now)
  if (s.status === 'finished') return s
  const rhythm = s.config.mode === 'rhythm'
  if (s.status === 'ready') {
    if (rhythm) return { ...s, status: 'running', startedAt: now + COUNT_IN_BEATS * beatMs(s.config) }
    s = { ...s, status: 'running', startedAt: now }
  }

  const t = now - s.startedAt!
  // Notes during the count-in, before step 0's window opens, are ignored.
  if (rhythm && t < -beatMs(s.config) / 2) return s
  const step = s.steps[s.index]!
  const expected = step.notes.map((n) => n.midi)
  const due = rhythm ? s.index * beatMs(s.config) : 0
  const tooEarly = rhythm && t < due - beatMs(s.config) / 2
  const j = step.notes.findIndex((n) => matches(n.midi, played, s.config.octave))

  if (j === -1 || tooEarly) {
    // Several wrong notes struck together (a wrong chord) count as one error.
    const err = s.lastError
    const sameChord = expected.length > 1 && err?.index === s.index && t - err.t <= CHORD_WINDOW_MS
    const lastError = { index: s.index, played, seq: (err?.seq ?? 0) + 1, t }
    if (sameChord) return { ...s, lastError }
    const errored: TestState = {
      ...s,
      events: [...s.events, { t, index: s.index, expected, played, correct: false }],
      errors: s.errors + 1,
      pending: [],
      lastError,
    }
    return s.config.onError === 'advance' && !rhythm ? advance(errored, 'miss', t) : errored
  }

  const pending = [...s.pending.filter((p) => p.note !== j && t - p.t <= CHORD_WINDOW_MS), { note: j, t }]
  if (pending.length < step.notes.length) return { ...s, pending }

  const event: PlayEvent = { t, index: s.index, expected, played, correct: true }
  if (rhythm) event.offset = Math.round(t - due)
  return advance({ ...s, events: [...s.events, event], correct: s.correct + 1 }, 'hit', t)
}
