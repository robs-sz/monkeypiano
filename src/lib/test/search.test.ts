import { DEFAULT_PREFS } from '../persist/storage'
import { configToSearch, resolveConfig, testSearchSchema } from './search'

describe('test search params', () => {
  it('drops invalid values instead of failing', () => {
    const s = testSearchSchema.parse({ mode: 'nope', duration: 31, clef: 'bass', low: 'X9', accidentals: 'true' })
    expect(s).toEqual({ clef: 'bass', accidentals: true })
  })

  it('coerces numeric strings', () => {
    expect(testSearchSchema.parse({ duration: '60', count: 100 })).toMatchObject({ duration: 60, count: 100 })
  })

  it('resolves against prefs with the clef default range', () => {
    const c = resolveConfig({ clef: 'bass' }, DEFAULT_PREFS)
    expect(c).toMatchObject({ clef: 'bass', low: 48, high: 60, mode: 'time', duration: 30 })
  })

  it('parses the Phase 2 params', () => {
    const s = testSearchSchema.parse({ key: 'F#', chords: '3', onError: 'advance', smart: 'true', bpm: '90', mode: 'rhythm' })
    expect(resolveConfig(s, DEFAULT_PREFS)).toMatchObject({ key: 'F#', chordSize: 3, onError: 'advance', smart: true, bpm: 90, mode: 'rhythm' })
    expect(testSearchSchema.parse({ key: 'H', chords: 4, bpm: 999 })).toEqual({})
    expect(resolveConfig(testSearchSchema.parse({ names: 'always' }), DEFAULT_PREFS).names).toBe('always')
    expect(resolveConfig({}, DEFAULT_PREFS).names).toBe('hesitate')
  })

  it('swaps an inverted range and round-trips', () => {
    const c = resolveConfig({ low: 'C5', high: 'C4' }, DEFAULT_PREFS)
    expect([c.low, c.high]).toEqual([60, 72])
    expect(resolveConfig(testSearchSchema.parse(configToSearch(c)), DEFAULT_PREFS)).toEqual(c)
  })
})
