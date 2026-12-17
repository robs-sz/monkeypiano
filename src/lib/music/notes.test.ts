import { accidentalGlyph, isBlackKey, matches, midiToName, nameToMidi, noteId, notesInRange, setMiddleCOctave, spell, targetName, toVexKey } from './notes'

describe('notes', () => {
  it('converts between names and MIDI numbers', () => {
    expect(nameToMidi('C4')).toBe(60)
    expect(nameToMidi('a0')).toBe(21)
    expect(nameToMidi('C8')).toBe(108)
    expect(nameToMidi('F#3')).toBe(54)
    expect(nameToMidi('Bb5')).toBe(82)
    expect(nameToMidi('Cb4')).toBe(59)
    expect(nameToMidi('C9')).toBeNull()
    expect(nameToMidi('H4')).toBeNull()
    expect(midiToName(60)).toBe('C4')
    expect(midiToName(61)).toBe('C#4')
    expect(midiToName(61, 'flat')).toBe('Db4')
    expect(midiToName(60, 'flat')).toBe('C4') // white keys ignore the preference
    expect(midiToName(21)).toBe('A0')
  })

  it('round-trips every piano key', () => {
    for (let m = 21; m <= 108; m++) {
      expect(nameToMidi(midiToName(m))).toBe(m)
      expect(nameToMidi(midiToName(m, 'flat'))).toBe(m)
    }
  })

  it('spells white keys with accidentals (E#, B#, Cb, Fb)', () => {
    expect(spell({ midi: 65, spelling: 'sharp' })).toEqual({ letter: 'E', acc: 1, octave: 4 })
    expect(spell({ midi: 60, spelling: 'sharp' })).toEqual({ letter: 'B', acc: 1, octave: 3 })
    expect(spell({ midi: 71, spelling: 'flat' })).toEqual({ letter: 'C', acc: -1, octave: 5 })
    expect(targetName({ midi: 64, spelling: 'flat' })).toBe('Fb4')
    expect(toVexKey({ midi: 60, spelling: 'sharp' })).toBe('b#/3')
    expect(toVexKey({ midi: 71, spelling: 'flat' })).toBe('cb/5')
    expect(nameToMidi(targetName({ midi: 60, spelling: 'sharp' }))).toBe(60)
  })

  it('builds VexFlow keys', () => {
    expect(toVexKey({ midi: 60, spelling: 'natural' })).toBe('c/4')
    expect(toVexKey({ midi: 61, spelling: 'sharp' })).toBe('c#/4')
    expect(toVexKey({ midi: 61, spelling: 'flat' })).toBe('db/4')
    expect(toVexKey({ midi: 70, spelling: 'flat' })).toBe('bb/4')
    expect(toVexKey({ midi: 47, spelling: 'natural' })).toBe('b/2')
  })

  it('prints accidentals relative to the key signature', () => {
    expect(accidentalGlyph({ midi: 60, spelling: 'natural' })).toBeNull()
    expect(accidentalGlyph({ midi: 66, spelling: 'flat' })).toBe('b')
    expect(accidentalGlyph({ midi: 66, spelling: 'sharp' }, 1)).toBeNull() // F# in G major
    expect(accidentalGlyph({ midi: 65, spelling: 'natural' }, 1)).toBe('n') // F natural in G major
    expect(accidentalGlyph({ midi: 70, spelling: 'flat' }, -1)).toBeNull()
  })

  it('matches with exact or any octave', () => {
    expect(matches(60, 60, 'exact')).toBe(true)
    expect(matches(60, 72, 'exact')).toBe(false)
    expect(matches(60, 72, 'any')).toBe(true)
    expect(matches(60, 61, 'any')).toBe(false)
  })

  it('lists notes in range', () => {
    expect(notesInRange(60, 72, false)).toEqual([60, 62, 64, 65, 67, 69, 71, 72])
    expect(notesInRange(60, 64, true)).toEqual([60, 61, 62, 63, 64])
    expect(isBlackKey(61)).toBe(true)
  })
})

describe('middle C naming', () => {
  afterEach(() => setMiddleCOctave(4))
  it('names middle C C3 in Yamaha style, without changing note IDs', () => {
    setMiddleCOctave(3)
    expect(midiToName(60)).toBe('C3')
    expect(midiToName(70, 'flat')).toBe('Bb3')
    expect(noteId(60)).toBe('C4')
    expect(nameToMidi('C4')).toBe(60)
  })
})
