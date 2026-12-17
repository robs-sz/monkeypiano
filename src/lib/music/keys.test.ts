import { fifthsOf, isDiatonic, keyAccidentals, KEYS, scaleSpellings, spellInKey } from './keys'
import { targetName } from './notes'

const scaleNames = (key: (typeof KEYS)[number], tonic: number) =>
  [0, 2, 4, 5, 7, 9, 11].map((s) => {
    const midi = tonic + s
    return targetName({ midi, spelling: scaleSpellings(key).get(midi % 12)! }).replace(/-?\d+$/, '')
  })

describe('keys', () => {
  it('counts sharps and flats', () => {
    expect(fifthsOf('C')).toBe(0)
    expect(fifthsOf('C#')).toBe(7)
    expect(fifthsOf('Cb')).toBe(-7)
    expect(keyAccidentals('D')).toEqual({ C: 1, D: 0, E: 0, F: 1, G: 0, A: 0, B: 0 })
    expect(keyAccidentals('Eb')).toEqual({ C: 0, D: 0, E: -1, F: 0, G: 0, A: -1, B: -1 })
  })

  it('spells major scales', () => {
    expect(scaleNames('C', 60)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B'])
    expect(scaleNames('F#', 66)).toEqual(['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#'])
    expect(scaleNames('Gb', 66)).toEqual(['Gb', 'Ab', 'Bb', 'Cb', 'Db', 'Eb', 'F'])
    expect(scaleNames('C#', 61)).toEqual(['C#', 'D#', 'E#', 'F#', 'G#', 'A#', 'B#'])
    expect(scaleNames('Cb', 59)).toEqual(['Cb', 'Db', 'Eb', 'Fb', 'Gb', 'Ab', 'Bb'])
  })

  it('every key spells its scale consistently with its signature', () => {
    for (const key of KEYS) {
      const acc = keyAccidentals(key)
      for (const [pc, spelling] of scaleSpellings(key)) {
        const name = targetName({ midi: 60 + pc, spelling })
        const letter = name[0] as keyof typeof acc
        const written = name.includes('#') ? 1 : name[1] === 'b' ? -1 : 0
        expect(written, `${key}: ${name}`).toBe(acc[letter])
      }
    }
  })

  it('spells notes in and out of the key', () => {
    expect(isDiatonic(66, 'G')).toBe(true)
    expect(isDiatonic(65, 'G')).toBe(false)
    expect(spellInKey(66, 'G', 0.9)).toEqual({ midi: 66, spelling: 'sharp' })
    expect(spellInKey(65, 'G', 0.1)).toEqual({ midi: 65, spelling: 'natural' })
    expect(spellInKey(61, 'C', 0.1)).toEqual({ midi: 61, spelling: 'sharp' })
    expect(spellInKey(61, 'C', 0.9)).toEqual({ midi: 61, spelling: 'flat' })
  })
})
