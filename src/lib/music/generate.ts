import { isDiatonic, spellInKey, type KeyName } from './keys'
import { notesInRange, pitchClass, type Midi, type Target } from './notes'

/** mulberry32: tiny, fast, seedable. Returns [value in [0,1), nextState]. */
export function nextRandom(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) | 0
  let t = s
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s]
}

/** One thing to play: a single note or a chord (ascending, distinct pitch classes). */
export interface Step {
  notes: Target[]
}

export interface GenerateOptions {
  low: Midi
  high: Midi
  /** Off: only notes of the key. On: all twelve pitches. */
  accidentals: boolean
  key: KeyName
  /** Notes per step. */
  chordSize: 1 | 2 | 3
  /** Grand staff: chords split between hands (left below `splitAt`, right at or above). */
  twoHands: boolean
  splitAt?: Midi
  /** Relative pick weight per MIDI note (default 1), for smart practice. */
  weights?: Record<number, number>
  /** Largest jump between consecutive steps' lowest notes (per hand), in semitones. */
  maxLeap?: number
  /** Learn mode: only these notes (intersected with the range and key). */
  only?: Midi[]
}

/** Every note a test with these options can ask for: in range, and in the key unless accidentals are on. */
export function notePool(opts: Pick<GenerateOptions, 'low' | 'high' | 'accidentals' | 'key'>): Midi[] {
  return notesInRange(opts.low, opts.high, true).filter((m) => opts.accidentals || isDiatonic(m, opts.key))
}

/** Smallest interval inside a one-hand chord: no seconds, so heads never collide. */
const MIN_CHORD_GAP = 3
/** One hand spans at most an octave. */
const MAX_HAND_SPAN = 12

class Rng {
  constructor(public state: number) {}
  next(): number {
    const [r, s] = nextRandom(this.state)
    this.state = s
    return r
  }
  pick<T>(items: T[], weight: (t: T) => number = () => 1): T {
    const total = items.reduce((a, t) => a + weight(t), 0)
    let r = this.next() * total
    for (const t of items) {
      r -= weight(t)
      if (r < 0) return t
    }
    return items[items.length - 1]!
  }
}

/** Every valid chord of `size` notes with `root` as its lowest note. */
function chordsOn(root: Midi, size: number, usable: Midi[]): Midi[][] {
  if (size <= 1) return [[root]]
  const out: Midi[][] = []
  const extend = (chord: Midi[]) => {
    if (chord.length === size) return void out.push(chord)
    const top = chord[chord.length - 1]!
    for (const m of usable) {
      if (m - top >= MIN_CHORD_GAP && m - root <= MAX_HAND_SPAN && !chord.some((c) => pitchClass(c) === pitchClass(m))) {
        extend([...chord, m])
      }
    }
  }
  extend([root])
  return out
}

/**
 * Builds one hand's notes: a root near `prevRoot` with a full chord above it. If no root
 * in range can carry a chord of `size`, tries a smaller one.
 */
function buildHand(
  pool: Midi[],
  size: number,
  prevRoot: Midi | null,
  rng: Rng,
  weight: (m: Midi) => number,
  maxLeap: number,
  excludePcs: Set<number>,
): Midi[] {
  const usable = pool.filter((m) => !excludePcs.has(pitchClass(m)))
  if (usable.length === 0 || size < 1) return []
  for (let n = size; n >= 1; n--) {
    const fits = (root: Midi) => chordsOn(root, n, usable).length > 0
    const tiers = [
      usable.filter((m) => m !== prevRoot && fits(m) && (prevRoot === null || Math.abs(m - prevRoot) <= maxLeap)),
      usable.filter((m) => m !== prevRoot && fits(m)),
      usable.filter(fits),
    ]
    const roots = tiers.find((t) => t.length > 0)
    if (!roots) continue
    const root = rng.pick(roots, weight)
    // A chord is as likely as the sum of its notes' weights.
    return rng.pick(chordsOn(root, n, usable), (c) => c.reduce((a, m) => a + weight(m), 0))
  }
  return []
}

/** Generates `n` steps after `prev`, deterministically from `rng`. */
export function generateSteps(
  opts: GenerateOptions,
  n: number,
  rng: number,
  prev: Step | null = null,
): { steps: Step[]; rng: number } {
  const pool = notePool(opts).filter((m) => !opts.only || opts.only.includes(m))
  if (pool.length === 0) throw new Error(`No notes in range ${opts.low}–${opts.high}`)
  const r = new Rng(rng)
  const maxLeap = opts.maxLeap ?? 12
  const weight = (m: Midi) => opts.weights?.[m] ?? 1
  const split = opts.splitAt ?? 60
  const left = pool.filter((m) => m < split)
  const right = pool.filter((m) => m >= split)
  const twoHands = opts.twoHands && opts.chordSize >= 2 && left.length > 0 && right.length > 0

  const steps: Step[] = []
  let last = prev?.notes.map((t) => t.midi) ?? []
  for (let i = 0; i < n; i++) {
    let midis: Midi[]
    if (twoHands) {
      const lowest = (hand: Midi[]) => last.find((m) => hand.includes(m)) ?? null
      const l = buildHand(left, Math.floor(opts.chordSize / 2), lowest(left), r, weight, maxLeap, new Set())
      const rh = buildHand(right, Math.ceil(opts.chordSize / 2), lowest(right), r, weight, maxLeap, new Set(l.map(pitchClass)))
      midis = [...l, ...rh]
    } else {
      midis = buildHand(pool, opts.chordSize, last[0] ?? null, r, weight, maxLeap, new Set())
    }
    midis.sort((a, b) => a - b)
    steps.push({ notes: midis.map((m) => spellInKey(m, opts.key, r.next())) })
    last = midis
  }
  return { steps, rng: r.state }
}
