/**
 * Song playback state machine. Pure: the component feeds it elapsed song time (`advance`) and
 * key presses (`press`).
 *
 *   wait mode: the song moves on its own but stops at each step until you press all its keys.
 *   play mode: the song keeps time; a step counts if all its keys are pressed within
 *              PLAY_WINDOW_S of it, otherwise it's missed when it passes.
 *
 *   listening: the app plays the song itself (see `listen`): every step passes as played, nothing
 *              is scored and key presses are ignored.
 *
 * Positions are in song seconds (the component scales real time by the chosen speed).
 */
import type { Midi } from '../music/notes'
import type { SongStep } from './song'

export const PLAY_MODES = ['wait', 'play'] as const
export type PlayMode = (typeof PLAY_MODES)[number]
export type PlayerStatus = 'ready' | 'playing' | 'paused' | 'finished'
/** How a played step went: clean, played after a wrong key, or passed by (play mode). */
export type StepMark = 'hit' | 'slip' | 'missed'

/** Play mode: how far from a step (song seconds, either side) its keys still count. */
export const PLAY_WINDOW_S = 0.2
/** Song seconds of falling notes before the first step reaches the keys. */
export const LEAD_S = 2

export interface PlayerState {
  mode: PlayMode
  steps: SongStep[]
  status: PlayerStatus
  /** The step to play next. */
  index: number
  /** Keys of the current step already pressed. */
  pending: Midi[]
  position: number
  hits: number
  misses: number
  wrong: number
  /** One mark per step already played, in order. */
  marks: StepMark[]
  /** A wrong key was pressed while the current step was due. */
  slipped: boolean
  /** Play mode: ms (song time) each hit was off its step; + is late. */
  offsets: number[]
  /** The app plays the song for you to hear; nothing is scored. */
  listening: boolean
}

export function createPlayer(steps: SongStep[], mode: PlayMode): PlayerState {
  return {
    mode,
    steps,
    status: 'ready',
    index: 0,
    pending: [],
    position: (steps[0]?.time ?? 0) - LEAD_S,
    hits: 0,
    misses: 0,
    wrong: 0,
    marks: [],
    slipped: false,
    offsets: [],
    listening: false,
  }
}

/** A fresh run that plays the song for you, already started. */
export const listen = (steps: SongStep[], mode: PlayMode): PlayerState => ({
  ...createPlayer(steps, mode),
  status: 'playing',
  listening: true,
})

export const start = (s: PlayerState): PlayerState =>
  s.status === 'ready' || s.status === 'paused' ? { ...s, status: 'playing' } : s
export const pause = (s: PlayerState): PlayerState => (s.status === 'playing' ? { ...s, status: 'paused' } : s)

const finishIfDone = (s: PlayerState): PlayerState =>
  s.index >= s.steps.length ? { ...s, status: 'finished', pending: [] } : s

/** Moves the song on by `dt` song seconds. */
export function advance(s: PlayerState, dt: number): PlayerState {
  if (s.status !== 'playing' || dt <= 0) return s
  let { index, misses, pending, marks, slipped } = s
  let position = s.position + dt
  if (s.listening) {
    while (index < s.steps.length && position >= s.steps[index]!.time) {
      index++
      marks = [...marks, 'hit']
    }
  } else if (s.mode === 'wait') {
    const due = s.steps[index]?.time
    if (due !== undefined) position = Math.min(position, due)
  } else {
    while (index < s.steps.length && position > s.steps[index]!.time + PLAY_WINDOW_S) {
      index++
      misses++
      pending = []
      marks = [...marks, 'missed']
      slipped = false
    }
  }
  return finishIfDone({ ...s, position, index, misses, pending, marks, slipped })
}

/** A key press. Starts a song that's ready; otherwise scores the press against the current step. */
export function press(s: PlayerState, midi: Midi): PlayerState {
  if (s.status === 'ready') return start(s)
  if (s.status !== 'playing' || s.listening) return s
  const step = s.steps[s.index]
  if (!step) return s
  const inWindow = s.mode === 'wait' || Math.abs(s.position - step.time) <= PLAY_WINDOW_S
  if (!inWindow || !step.notes.some((n) => n.midi === midi)) return { ...s, wrong: s.wrong + 1, slipped: true }
  if (s.pending.includes(midi)) return s
  const pending = [...s.pending, midi]
  if (pending.length < step.notes.length) return { ...s, pending }
  const offsets = s.mode === 'play' ? [...s.offsets, Math.round((s.position - step.time) * 1000)] : s.offsets
  const marks = [...s.marks, s.slipped ? ('slip' as const) : ('hit' as const)]
  return finishIfDone({ ...s, index: s.index + 1, pending: [], hits: s.hits + 1, offsets, marks, slipped: false })
}

/** Share of steps hit, with wrong keys counted against it too. */
export function accuracyOf(s: Pick<PlayerState, 'hits' | 'misses' | 'wrong'>): number {
  const total = s.hits + s.misses + s.wrong
  return total === 0 ? 0 : Math.round((s.hits / total) * 100)
}
