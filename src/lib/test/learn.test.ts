import { generateSteps, notePool } from '../music/generate'
import { nameToMidi } from '../music/notes'
import { latencyFromTaps } from './calibrate'
import { CLEFS, RANGE_PRESETS } from './config'
import { LANDMARKS, learnNotes, learnWeights, nextNote, passedLearnTest } from './learn'

const n = (name: string) => nameToMidi(name)!
const names = (...xs: string[]) => xs.map(n)
const cMajor = (low: string, high: string) => notePool({ low: n(low), high: n(high), accidentals: false, key: 'C' })

describe('learn mode', () => {
  it('starts with the landmarks in range', () => {
    expect(learnNotes(cMajor('C4', 'C5'), [], 'treble')).toEqual(names('C4', 'G4', 'C5'))
    expect(learnNotes(cMajor('C3', 'C4'), [], 'bass')).toEqual(names('C3', 'F3', 'C4'))
  })

  it('fills up to three notes from the nearest ones when the range has fewer landmarks', () => {
    // Only C5 is a landmark here; then the notes a staff step away (the lower one on a tie).
    expect(learnNotes(cMajor('A4', 'F5'), [], 'treble')).toEqual(names('A4', 'B4', 'C5'))
  })

  it('keeps learned notes that are still in range', () => {
    const learned = names('E4', 'A5')
    expect(learnNotes(cMajor('C4', 'C5'), learned, 'treble')).toEqual(names('C4', 'E4', 'G4', 'C5'))
  })

  it('adds the nearest natural next, before sharps and flats', () => {
    const pool = notePool({ low: n('C4'), high: n('C5'), accidentals: true, key: 'C' })
    expect(nextNote(pool, names('C4', 'G4', 'C5'))).toBe(n('D4'))
    const naturals = pool.filter((m) => ![1, 3, 6, 8, 10].includes(m % 12))
    expect(nextNote(pool, naturals)).toBe(n('C#4'))
    expect(nextNote(cMajor('C4', 'C5'), cMajor('C4', 'C5'))).toBeNull()
  })

  it('passes a test when every note came up 3+ times and was 90% right', () => {
    const notes = names('C4', 'G4')
    const stat = (name: string, seen: number, errors = 0, reveals = 0) => ({ midi: n(name), seen, errors, reveals, avgMs: 500 })
    expect(passedLearnTest([stat('C4', 10, 1), stat('G4', 3)], notes, false)).toBe(true)
    expect(passedLearnTest([stat('C4', 10, 2), stat('G4', 3)], notes, false)).toBe(false) // 80%
    expect(passedLearnTest([stat('C4', 10, 0, 2), stat('G4', 3)], notes, false)).toBe(true) // reveals count half
    expect(passedLearnTest([stat('C4', 10), stat('G4', 2)], notes, false)).toBe(false) // G4 too rare
    expect(passedLearnTest([stat('C4', 10)], notes, false)).toBe(false) // G4 never came up
    expect(passedLearnTest([stat('C4', 10), stat('G4', 10)], notes, true)).toBe(false) // names always on
  })

  it('weights the newest learned note', () => {
    expect(learnWeights(names('D4', 'E4'), names('C4', 'D4', 'E4', 'G4'))).toEqual({ [n('E4')]: 3 })
    expect(learnWeights([], names('C4', 'G4', 'C5'))).toEqual({})
  })

  it('generates only the given notes', () => {
    const only = names('C4', 'G4', 'C5')
    const { steps } = generateSteps({ low: n('C4'), high: n('C5'), accidentals: false, key: 'C', chordSize: 1, twoHands: false, only }, 100, 7)
    expect(new Set(steps.map((s) => s.notes[0]!.midi))).toEqual(new Set(only))
  })

  it('has landmarks and presets that are real notes', () => {
    for (const clef of CLEFS) {
      expect(LANDMARKS[clef].every((m) => Number.isInteger(m))).toBe(true)
      for (const p of RANGE_PRESETS[clef]) expect(n(p.low)).toBeLessThan(n(p.high))
    }
  })
})

describe('timing calibration', () => {
  const clicks = [0, 600, 1200, 1800, 2400, 3000]
  it('takes the median offset from the nearest click', () => {
    expect(latencyFromTaps([40, 650, 1230, 1850, 2700], clicks, 600)).toBe(45) // 2700 is too far off: dropped
    expect(latencyFromTaps([-20, 580, 1190, 1790], clicks, 600)).toBe(-15)
  })
  it('needs at least four taps near the clicks', () => {
    expect(latencyFromTaps([40, 650, 1230], clicks, 600)).toBeNull()
  })
})
