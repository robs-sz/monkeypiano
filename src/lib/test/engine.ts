import { generateSteps, type GenerateOptions, type Step } from '../music/generate'
import { matches, type Midi } from '../music/notes'
import { CHORD_WINDOW_MS, COUNT_IN_BEATS, NOTES_PER_LINE, type TestConfig } from './config'

export type Status = 'ready' | 'running' | 'finished'
export type Outcome = 'hit' | 'miss'

export interface PlayEvent {
  t: number
  index: number
  expected: Midi[]
  played: Midi | null
  correct: boolean
  offset?: number
}

export interface TestState {
  config: TestConfig
  status: Status
  steps: Step[]
  index: number
  outcomes: Outcome[]
  rng: number
  weights?: Record<number, number>
  only?: Midi[]
  startedAt: number | null
  endedAt: number | null
  events: PlayEvent[]
  correct: number
  errors: number
  pending: { note: number; t: number }[]
  lastError: { index: number; played: Midi; seq: number; t: number } | null
  revealed: number[]
}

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

export function revealName(s: TestState): TestState {
  if (s.status !== 'running' || s.revealed.includes(s.index)) return s
  return { ...s, revealed: [...s.revealed, s.index] }
}

export function elapsedMs(s: TestState, now: number): number {
  if (s.startedAt === null) return 0
  return Math.max(0, (s.endedAt ?? now) - s.startedAt)
}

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
  if (rhythm && t < -beatMs(s.config) / 2) return s
  const step = s.steps[s.index]!
  const expected = step.notes.map((n) => n.midi)
  const due = rhythm ? s.index * beatMs(s.config) : 0
  const tooEarly = rhythm && t < due - beatMs(s.config) / 2
  const j = step.notes.findIndex((n) => matches(n.midi, played, s.config.octave))

  if (j === -1 || tooEarly) {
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
