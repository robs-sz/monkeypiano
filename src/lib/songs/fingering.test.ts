import { BUILTIN_SONGS } from './builtin'
import { fingeringOf } from './fingering'
import { parseVoice, type Hand } from './song'

const fingers = (text: string, hand: Hand = 'right') => {
  const notes = parseVoice(text, hand, 60)
  const f = fingeringOf(notes)
  return notes.map((n) => f.get(n))
}

describe('fingering', () => {
  it('plays five notes up in one hand position', () => {
    expect(fingers('C4 D4 E4 F4 G4')).toEqual([1, 2, 3, 4, 5])
    expect(fingers('C3 B2 A2 G2 F2', 'left')).toEqual([1, 2, 3, 4, 5])
  })

  it('passes the thumb under in a C major scale', () => {
    expect(fingers('C4 D4 E4 F4 G4 A4 B4 C5')).toEqual([1, 2, 3, 1, 2, 3, 4, 5])
    expect(fingers('C3 B2 A2 G2 F2 E2 D2 C2', 'left')).toEqual([1, 2, 3, 1, 2, 3, 4, 5])
  })

  it('fingers a triad from the bottom up in the right hand, top down in the left', () => {
    expect(fingers('C4+E4+G4')).toEqual([1, 3, 5])
    expect(fingers('C3+E3+G3', 'left')).toEqual([5, 3, 1])
  })

  it('fingers the Für Elise left hand 5 2 1 on each broken chord', () => {
    const song = BUILTIN_SONGS.find((s) => s.id === 'fur-elise')!
    const f = fingeringOf(song.notes)
    const left = song.notes.filter((n) => n.hand === 'left').map((n) => f.get(n))
    expect(left).toEqual(Array.from({ length: left.length }, (_, i) => [5, 2, 1][i % 3]))
  })

  it('gives every note of the built-in songs a finger', () => {
    for (const song of BUILTIN_SONGS) {
      const f = fingeringOf(song.notes)
      expect(song.notes.every((n) => f.has(n)), song.id).toBe(true)
    }
  })
})
