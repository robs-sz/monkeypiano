import { DEFAULT_CONFIG } from './config'
import { createTest, playNote, revealName, tick, type PlayEvent, type TestState } from './engine'
import { computeStats, noteStatsOf, perSecond, type TestResult } from './scoring'
import { smartWeights } from './smart'

const ev = (t: number, expected: number, played: number, index: number): PlayEvent => ({
  t, expected: [expected], played, index, correct: expected === played,
})

describe('scoring', () => {
  it('computes NPM, raw NPM and accuracy for a finished time test', () => {
    let s: TestState = createTest({ ...DEFAULT_CONFIG, mode: 'time', duration: 15 }, 1)
    // 30 correct + 10 wrong in 15 s
    for (let i = 0; i < 30; i++) {
      const cur = s.steps[s.index]!.notes[0]!.midi
      if (i % 3 === 0) s = playNote(s, cur === 60 ? 62 : 60, i * 400)
      s = playNote(s, cur, i * 400 + 100)
    }
    s = tick(s, 20000)
    const r = computeStats(s)
    expect(r.durationSec).toBe(15)
    expect(r.correct).toBe(30)
    expect(r.errors).toBe(10)
    expect(r.npm).toBe(120)
    expect(r.rawNpm).toBe(160)
    expect(r.accuracy).toBe(75)
    expect(r.perSecond).toHaveLength(15)
  })

  it('builds per-second samples with a partial last second', () => {
    const events = [ev(0, 60, 60, 0), ev(500, 62, 62, 1), ev(1200, 64, 65, 2), ev(1400, 64, 64, 2)]
    const ps = perSecond(events, 1500)
    expect(ps).toEqual([
      { s: 1, npm: 120, raw: 120, errors: 0 },
      { s: 2, npm: 120, raw: 240, errors: 1 },
    ])
  })

  it('ranks weakest notes by error rate and reaction time', () => {
    const events = [
      ev(0, 60, 60, 0),
      ev(300, 62, 62, 1),
      ev(500, 64, 65, 2),
      ev(700, 64, 64, 2),
      ev(2700, 65, 65, 3),
      ev(2900, 62, 62, 4),
    ]
    const { noteStats, weakest } = noteStatsOf(events)
    expect(noteStats.find((n) => n.midi === 62)).toEqual({ midi: 62, seen: 2, errors: 0, reveals: 0, avgMs: 250 })
    expect(noteStats.find((n) => n.midi === 60)!.avgMs).toBeNull()
    expect(weakest[0]!.midi).toBe(64)
    expect(weakest[1]!.midi).toBe(65)
  })

  it('handles an empty test', () => {
    const r = computeStats(createTest(DEFAULT_CONFIG, 1))
    expect(r.accuracy).toBe(0)
    expect(r.npm).toBe(0)
  })
})

describe('chord and rhythm scoring', () => {
  it('attributes chord outcomes to every note of the chord', () => {
    const events: PlayEvent[] = [
      { t: 0, index: 0, expected: [60, 64], played: 64, correct: true },
      { t: 500, index: 1, expected: [62, 65], played: 70, correct: false },
      { t: 900, index: 1, expected: [62, 65], played: 65, correct: true },
    ]
    const { noteStats } = noteStatsOf(events)
    expect(noteStats.find((n) => n.midi === 62)).toEqual({ midi: 62, seen: 1, errors: 1, reveals: 0, avgMs: 900 })
    expect(noteStats.find((n) => n.midi === 65)).toEqual({ midi: 65, seen: 1, errors: 1, reveals: 0, avgMs: 900 })
  })

  it('computes timing stats for rhythm mode', () => {
    let s: TestState = createTest({ ...DEFAULT_CONFIG, mode: 'rhythm', count: 25, bpm: 60 }, 1)
    const play = (now: number) => (s = playNote(s, s.steps[s.index]!.notes[0]!.midi, now))
    play(-4000) // starts the count-in; beat 0 is at 0
    play(0) // on the beat
    play(1050) // +50
    play(1930) // -70
    play(3100) // +100
    s = tick(s, 4600) // beat 4 missed
    const t = computeStats(s).timing!
    expect(t.offsets).toEqual([0, 50, -70, 100, null])
    expect(t.hits).toBe(4)
    expect(t.misses).toBe(1)
    expect(t.meanAbsMs).toBe(55)
    expect(t.biasMs).toBe(20)
    expect(t.onTimePct).toBe(60)
  })

  it('omits timing outside rhythm mode', () => {
    expect(computeStats(createTest(DEFAULT_CONFIG, 1)).timing).toBeUndefined()
  })
})

describe('smartWeights', () => {
  const result = (noteStats: TestResult['noteStats']): TestResult =>
    ({ noteStats }) as TestResult

  it('is empty without history', () => {
    expect(smartWeights([])).toEqual({})
  })

  it('weights error-prone and slow notes up, between 1 and 5', () => {
    const w = smartWeights([
      result([
        { midi: 60, seen: 10, errors: 0, avgMs: 500 },
        { midi: 62, seen: 10, errors: 6, avgMs: 500 },
        { midi: 64, seen: 10, errors: 0, avgMs: 1500 },
      ]),
    ])
    expect(w[60]).toBe(1)
    expect(w[62]).toBe(5)
    expect(w[64]).toBeGreaterThan(1)
    expect(w[64]).toBeLessThan(5)
  })

  it('aggregates across tests and smooths rarely seen notes', () => {
    const w = smartWeights([
      result([{ midi: 60, seen: 1, errors: 1, avgMs: null }, { midi: 62, seen: 20, errors: 10, avgMs: 500 }]),
      result([{ midi: 62, seen: 20, errors: 10, avgMs: 500 }]),
    ])
    expect(w[62]).toBeGreaterThan(w[60]!)
  })
})

describe('name reveals', () => {
  it('records each step once, only while running', () => {
    let s = createTest({ ...DEFAULT_CONFIG, mode: 'count', count: 25 }, 1)
    expect(revealName(s)).toBe(s) // not started yet
    s = playNote(s, s.steps[0]!.notes[0]!.midi, 0)
    s = revealName(s)
    expect(revealName(s)).toBe(s)
    expect(s.revealed).toEqual([1])
    const midi = s.steps[1]!.notes[0]!.midi
    s = playNote(s, midi, 3000)
    const stat = computeStats(s).noteStats.find((n) => n.midi === midi)!
    expect(stat.reveals).toBe(1)
  })

  it('a reveal counts as half a miss when ranking weak notes', () => {
    const events = [ev(0, 60, 60, 0), ev(500, 62, 62, 1), ev(1000, 64, 64, 2), ev(1500, 65, 66, 3), ev(2000, 65, 65, 3)]
    // 62 needed its name twice (= 1 miss); 65 had one real miss. Same reaction times.
    const { weakest } = noteStatsOf(events, [[62], [62]])
    const s62 = weakest.find((n) => n.midi === 62)!
    expect(s62.reveals).toBe(2)
    expect(weakest.map((n) => n.midi).slice(0, 2).sort()).toEqual([62, 65])
    const { weakest: once } = noteStatsOf(events, [[62]])
    expect(once[0]!.midi).toBe(65) // one reveal (½) ranks below a real miss
  })

  it('smart weights treat reveals as half misses', () => {
    const result = (noteStats: TestResult['noteStats']): TestResult => ({ noteStats }) as TestResult
    const w = smartWeights([
      result([
        { midi: 60, seen: 10, errors: 0, reveals: 0, avgMs: 500 },
        { midi: 62, seen: 10, errors: 0, reveals: 4, avgMs: 500 },
        { midi: 64, seen: 10, errors: 4, reveals: 0, avgMs: 500 },
      ]),
    ])
    expect(w[62]).toBeGreaterThan(w[60]!)
    expect(w[64]).toBeGreaterThan(w[62]!)
  })
})
