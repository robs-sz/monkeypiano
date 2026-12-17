import { generateSteps, type GenerateOptions } from './generate'
import { isDiatonic } from './keys'
import { isBlackKey, pitchClass } from './notes'

const opts: GenerateOptions = { low: 60, high: 72, accidentals: false, key: 'C', chordSize: 1, twoHands: false }
const midis = (o: GenerateOptions, n: number, seed: number) =>
  generateSteps(o, n, seed).steps.map((s) => s.notes.map((t) => t.midi))

describe('generateSteps', () => {
  it('is deterministic for a seed', () => {
    expect(generateSteps(opts, 50, 42)).toEqual(generateSteps(opts, 50, 42))
    expect(midis(opts, 50, 42)).not.toEqual(midis(opts, 50, 43))
  })

  it('single notes: in range, no repeats, no black keys in C without accidentals', () => {
    const steps = midis(opts, 500, 7)
    steps.forEach((s, i) => {
      expect(s).toHaveLength(1)
      expect(s[0]).toBeGreaterThanOrEqual(60)
      expect(s[0]).toBeLessThanOrEqual(72)
      expect(isBlackKey(s[0]!)).toBe(false)
      if (i > 0) expect(s[0]).not.toBe(steps[i - 1]![0])
    })
  })

  it('spells black keys as sharps or flats when accidentals are on', () => {
    const { steps } = generateSteps({ ...opts, accidentals: true }, 500, 3)
    const black = steps.map((s) => s.notes[0]!).filter((t) => isBlackKey(t.midi))
    expect(black.length).toBeGreaterThan(0)
    expect(new Set(black.map((t) => t.spelling))).toEqual(new Set(['sharp', 'flat']))
  })

  it('stays in the key and uses its spelling', () => {
    const { steps } = generateSteps({ ...opts, key: 'D' }, 300, 5)
    for (const s of steps) {
      const t = s.notes[0]!
      expect(isDiatonic(t.midi, 'D')).toBe(true)
      if (pitchClass(t.midi) === 6 || pitchClass(t.midi) === 1) expect(t.spelling).toBe('sharp')
    }
  })

  it('respects maxLeap and continues from prev', () => {
    const o = { ...opts, low: 36, high: 84, maxLeap: 5 }
    const { steps } = generateSteps(o, 300, 9, { notes: [{ midi: 60, spelling: 'natural' }] })
    let last = 60
    for (const s of steps) {
      expect(Math.abs(s.notes[0]!.midi - last)).toBeLessThanOrEqual(5)
      last = s.notes[0]!.midi
    }
  })

  it('builds one-hand chords: sorted, no seconds, within an octave, distinct pitch classes', () => {
    for (const size of [2, 3] as const) {
      for (const s of midis({ ...opts, low: 48, high: 84, chordSize: size }, 300, size)) {
        expect(s).toHaveLength(size)
        expect([...s].sort((a, b) => a - b)).toEqual(s)
        for (let i = 1; i < s.length; i++) expect(s[i]! - s[i - 1]!).toBeGreaterThanOrEqual(3)
        expect(s.at(-1)! - s[0]!).toBeLessThanOrEqual(12)
        expect(new Set(s.map(pitchClass)).size).toBe(s.length)
      }
    }
  })

  it('splits chords between hands on the grand staff', () => {
    const o = { ...opts, low: 48, high: 72, chordSize: 2 as const, twoHands: true }
    for (const s of midis(o, 200, 11)) {
      expect(s).toHaveLength(2)
      expect(s[0]).toBeLessThan(60)
      expect(s[1]).toBeGreaterThanOrEqual(60)
      expect(pitchClass(s[0]!)).not.toBe(pitchClass(s[1]!))
    }
    for (const s of midis({ ...o, chordSize: 3 }, 200, 12)) {
      expect(s.filter((m) => m < 60)).toHaveLength(1)
      expect(s.filter((m) => m >= 60)).toHaveLength(2)
    }
  })

  it('falls back to smaller chords when the range is too narrow', () => {
    for (const s of midis({ ...opts, low: 60, high: 62, chordSize: 3 }, 20, 1)) expect(s.length).toBe(1)
  })

  it('favours heavily weighted notes', () => {
    const steps = midis({ ...opts, weights: { 64: 50 } }, 1000, 2)
    const e = steps.filter((s) => s[0] === 64).length
    // E can't repeat back-to-back, so at most ~half; uniform would be ~1/8.
    expect(e / steps.length).toBeGreaterThan(0.35)
  })

  it('handles a single-note range', () => {
    expect(midis({ ...opts, low: 60, high: 60 }, 3, 1)).toEqual([[60], [60], [60]])
  })
})
