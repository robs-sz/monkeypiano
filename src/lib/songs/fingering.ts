import { isBlackKey } from '../music/notes'
import { STEP_TOLERANCE_S, type Hand, type SongNote } from './song'

export type Finger = 1 | 2 | 3 | 4 | 5
export type Fingering = Map<SongNote, Finger>

const FINGERS: Finger[] = [1, 2, 3, 4, 5]

const SPANS: Record<string, [number, number, number, number, number, number]> = {
  '12': [-5, -3, 1, 5, 8, 10],
  '13': [-4, -2, 3, 7, 10, 12],
  '14': [-3, -1, 5, 9, 12, 14],
  '15': [-1, 1, 7, 10, 13, 15],
  '23': [1, 1, 1, 2, 3, 5],
  '24': [1, 1, 3, 4, 5, 7],
  '25': [2, 2, 5, 6, 8, 10],
  '34': [1, 1, 1, 2, 2, 4],
  '35': [1, 1, 3, 4, 5, 7],
  '45': [1, 1, 1, 2, 3, 5],
}
const JUMP = 12
const REST_S = 0.3
const SEMITONES_PER_FINGER = 1.75
const REPEAT_SWAP = 3

function pairCost(p1: number, f1: Finger, p2: number, f2: Finger): number {
  if (f1 === f2) return p1 === p2 ? 0 : JUMP + 3
  if (p1 === p2) return REPEAT_SWAP
  const [lo, hi, d] = f1 < f2 ? [f1, f2, p2 - p1] : [f2, f1, p1 - p2]
  const [minPrac, minComf, minRel, maxRel, maxComf, maxPrac] = SPANS[`${lo}${hi}`]!
  let cost = Math.max(0, minRel - d, d - maxRel) + 2 * Math.max(0, minComf - d, d - maxComf)
  if (lo === 1 && d < 0) cost += 1
  const over = Math.max(0, minPrac - d, d - maxPrac)
  return over > 0 ? Math.min(cost, JUMP + over / 2) : cost
}

interface Chord {
  notes: SongNote[]
  pitches: number[]
  time: number
  end: number
}

function combos(k: number, from = 0): Finger[][] {
  if (k === 0) return [[]]
  const out: Finger[][] = []
  for (let i = from; i <= FINGERS.length - k; i++) for (const rest of combos(k - 1, i + 1)) out.push([FINGERS[i]!, ...rest])
  return out
}

function chordCost(c: Chord, fs: Finger[]): number {
  let cost = 0
  c.pitches.forEach((p, i) => {
    if (c.pitches.length === 1 && (fs[i] === 4 || fs[i] === 5)) cost += 1
    if (isBlackKey(Math.abs(p)) && fs[i] === 1) cost += 2
    if (isBlackKey(Math.abs(p)) && fs[i] === 5) cost += 1
    if (i === 0) return
    cost += pairCost(c.pitches[i - 1]!, fs[i - 1]!, p, fs[i]!)
    cost += Math.abs((p - c.pitches[i - 1]!) / SEMITONES_PER_FINGER - (fs[i]! - fs[i - 1]!))
  })
  return cost
}

function moveCost(a: Chord, fa: Finger[], b: Chord, fb: Finger[]): number {
  let sum = 0
  a.pitches.forEach((p, i) => b.pitches.forEach((q, j) => (sum += pairCost(p, fa[i]!, q, fb[j]!))))
  const cost = sum / (a.pitches.length * b.pitches.length)
  return b.time - a.end > REST_S ? cost / 2 : cost
}

function chordsOf(notes: SongNote[], hand: Hand): Chord[] {
  const sign = hand === 'right' ? 1 : -1
  const chords: Chord[] = []
  for (const n of notes.filter((n) => n.hand === hand).sort((a, b) => a.time - b.time || sign * (a.midi - b.midi))) {
    const last = chords.at(-1)
    if (last && n.time - last.time <= STEP_TOLERANCE_S) {
      if (last.notes.length < FINGERS.length && !last.notes.some((x) => x.midi === n.midi)) {
        last.notes.push(n)
        last.pitches.push(sign * n.midi)
      }
      last.end = Math.max(last.end, n.time + n.duration)
    } else chords.push({ notes: [n], pitches: [sign * n.midi], time: n.time, end: n.time + n.duration })
  }
  return chords
}

function fingerHand(chords: Chord[], out: Fingering) {
  if (chords.length === 0) return
  const options = chords.map((c) => combos(c.notes.length))
  let costs = options[0]!.map((fs) => chordCost(chords[0]!, fs))
  const back: number[][] = []
  for (let i = 1; i < chords.length; i++) {
    const prev = options[i - 1]!
    const from: number[] = []
    costs = options[i]!.map((fs) => {
      let best = Infinity
      let arg = 0
      prev.forEach((pf, j) => {
        const c = costs[j]! + moveCost(chords[i - 1]!, pf, chords[i]!, fs)
        if (c < best) [best, arg] = [c, j]
      })
      from.push(arg)
      return best + chordCost(chords[i]!, fs)
    })
    back.push(from)
  }
  let pick = costs.indexOf(Math.min(...costs))
  for (let i = chords.length - 1; i >= 0; i--) {
    const fs = options[i]![pick]!
    chords[i]!.notes.forEach((n, j) => out.set(n, fs[j]!))
    if (i > 0) pick = back[i - 1]![pick]!
  }
}

export function fingeringOf(notes: SongNote[]): Fingering {
  const out: Fingering = new Map()
  fingerHand(chordsOf(notes, 'right'), out)
  fingerHand(chordsOf(notes, 'left'), out)
  return out
}
