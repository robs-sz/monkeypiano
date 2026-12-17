import { isBlackKey } from '../lib/music/notes'
import { layoutKeys } from './keyboardLayout'

describe('layoutKeys', () => {
  it('shows just the range, padded to whole octaves, before measuring', () => {
    const l = layoutKeys(60, 72, 40, 0)
    expect(l.keys[0]).toBe(60)
    expect(l.keys.at(-1)).toBe(72)
    expect(l.keyW).toBe(40)
  })

  it('fills the width with extra keys on both sides at the natural key size', () => {
    const l = layoutKeys(60, 72, 40, 1000) // room for 25 white keys
    expect(l.whites).toHaveLength(25)
    expect(l.keyW).toBe(40)
    expect(isBlackKey(l.keys[0]!)).toBe(false)
    expect(isBlackKey(l.keys.at(-1)!)).toBe(false)
    const left = l.whites.filter((m) => m < 60).length
    const right = l.whites.filter((m) => m > 72).length
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1) // range stays centred
  })

  it('shrinks keys only when the range itself does not fit', () => {
    const l = layoutKeys(36, 84, 40, 300) // 4 octaves = 29 whites into 300px
    expect(l.whites).toHaveLength(29)
    expect(l.keyW).toBeCloseTo(300 / 29)
  })

  it('stops at the ends of a real piano', () => {
    const l = layoutKeys(21, 30, 40, 4000)
    expect(l.keys[0]).toBe(21)
    expect(l.keys.at(-1)).toBeLessThanOrEqual(108)
  })
})
