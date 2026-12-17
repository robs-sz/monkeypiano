import { CHORD_WINDOW_MS, configKey, COUNT_IN_BEATS, DEFAULT_CONFIG, NOTES_PER_LINE, type TestConfig } from './config'
import { createTest, playNote, tick, type TestState } from './engine'

const timeCfg: TestConfig = { ...DEFAULT_CONFIG, mode: 'time', duration: 15 }
const countCfg: TestConfig = { ...DEFAULT_CONFIG, mode: 'count', count: 25 }
const chordCfg: TestConfig = { ...countCfg, chordSize: 3, low: 48, high: 84 }
const rhythmCfg: TestConfig = { ...DEFAULT_CONFIG, mode: 'rhythm', count: 25, bpm: 60 } // 1 beat = 1000 ms

const notesOf = (s: TestState) => s.steps[s.index]!.notes.map((n) => n.midi)
const current = (s: TestState) => notesOf(s)[0]!
const playRight = (s: TestState, now: number) => notesOf(s).reduce((acc, m) => playNote(acc, m, now), s)
const wrongFor = (s: TestState) => [60, 62, 64].find((m) => !notesOf(s).includes(m))!
/** Rhythm mode: a note at `at - count-in` starts the count-in, then step 0 is played on beat 0 (`at`). */
const rhythmFrom = (at: number, cfg = rhythmCfg) =>
  playRight(playRight(createTest(cfg, 1), at - COUNT_IN_BEATS * 1000), at)

describe('engine: single notes', () => {
  it('starts on the first played note', () => {
    const s0 = createTest(timeCfg, 1)
    expect(s0.status).toBe('ready')
    expect(tick(s0, 999999)).toBe(s0)
    const s1 = playRight(s0, 5000)
    expect(s1.status).toBe('running')
    expect(s1.startedAt).toBe(5000)
    expect(s1.events[0]!.t).toBe(0)
  })

  it('advances on correct notes and not on wrong ones', () => {
    let s = playRight(createTest(timeCfg, 1), 0)
    expect(s.index).toBe(1)
    s = playNote(s, wrongFor(s), 100)
    expect(s.index).toBe(1)
    expect(s.errors).toBe(1)
    expect(s.lastError).toMatchObject({ index: 1, seq: 1 })
    s = playNote(s, wrongFor(s), 150)
    expect(s.errors).toBe(2) // single notes: every wrong note counts
    expect(s.lastError!.seq).toBe(2)
    s = playRight(s, 200)
    expect(s.index).toBe(2)
    expect(s.correct).toBe(2)
    expect(s.outcomes).toEqual(['hit', 'hit'])
  })

  it('with onError=advance, a wrong note marks the step missed and moves on', () => {
    let s = createTest({ ...countCfg, onError: 'advance' }, 1)
    s = playNote(s, wrongFor(s), 0)
    expect(s.index).toBe(1)
    expect(s.outcomes).toEqual(['miss'])
    expect(s.errors).toBe(1)
  })

  it('accepts any octave when configured', () => {
    let s = createTest({ ...timeCfg, octave: 'any' }, 1)
    s = playNote(s, current(s) + 12, 0)
    expect(s.correct).toBe(1)
  })

  it('finishes time mode after the duration and ignores later notes', () => {
    let s = playRight(createTest(timeCfg, 1), 1000)
    expect(tick(s, 15999).status).toBe('running')
    s = tick(s, 16000)
    expect(s.status).toBe('finished')
    expect(s.endedAt).toBe(16000)
    expect(playRight(s, 16500)).toBe(s)
  })

  it('a note played after time is up does not count', () => {
    let s = playRight(createTest(timeCfg, 1), 0)
    s = playRight(s, 20000)
    expect(s.status).toBe('finished')
    expect(s.correct).toBe(1)
  })

  it('keeps generating steps in time mode', () => {
    let s = createTest(timeCfg, 1)
    for (let i = 0; i < NOTES_PER_LINE * 10; i++) s = playRight(s, i * 10)
    expect(s.steps.length - s.index).toBeGreaterThanOrEqual(NOTES_PER_LINE * 3)
    for (let i = 1; i < s.steps.length; i++) expect(current({ ...s, index: i })).not.toBe(current({ ...s, index: i - 1 }))
  })

  it('finishes count mode on the last correct note', () => {
    let s = createTest(countCfg, 1)
    expect(s.steps).toHaveLength(25)
    for (let i = 0; i < 24; i++) s = playRight(s, i * 100)
    expect(s.status).toBe('running')
    s = playRight(s, 3000)
    expect(s.status).toBe('finished')
    expect(s.endedAt).toBe(3000)
    expect(s.correct).toBe(25)
  })

  it('passes weights to the generator', () => {
    const s = createTest({ ...countCfg, count: 100 }, 1, { 67: 100 })
    expect(s.steps.filter((st) => st.notes[0]!.midi === 67).length).toBeGreaterThan(30)
  })
})

describe('engine: chords', () => {
  it('needs every note of the chord, in any order', () => {
    let s = createTest(chordCfg, 1)
    const [a, b, c] = notesOf(s)
    s = playNote(s, c!, 0)
    s = playNote(s, a!, 50)
    expect(s.index).toBe(0)
    expect(s.pending).toHaveLength(2)
    s = playNote(s, b!, 100)
    expect(s.index).toBe(1)
    expect(s.correct).toBe(1)
    expect(s.events).toHaveLength(1)
    expect(s.events[0]!.expected).toEqual([a, b, c])
  })

  it('forgets chord notes struck longer than the window ago', () => {
    let s = createTest(chordCfg, 1)
    const [a, b, c] = notesOf(s)
    s = playNote(s, a!, 0)
    s = playNote(s, b!, 100)
    s = playNote(s, c!, 100 + CHORD_WINDOW_MS + 1) // a is now too old
    expect(s.index).toBe(0)
    s = playNote(s, a!, 100 + CHORD_WINDOW_MS + 50)
    expect(s.index).toBe(0) // b expired too
    s = playNote(s, b!, 100 + CHORD_WINDOW_MS + 80)
    expect(s.index).toBe(1)
  })

  it('a wrong chord counts as one error and resets the chord', () => {
    let s = createTest(chordCfg, 1)
    const [a] = notesOf(s)
    const wrong = [30, 31, 32]
    s = playNote(s, a!, 0)
    for (const w of wrong) s = playNote(s, w, 10)
    expect(s.errors).toBe(1)
    expect(s.pending).toEqual([])
    expect(s.lastError!.seq).toBe(3)
    s = playNote(s, 33, 10 + CHORD_WINDOW_MS + 1)
    expect(s.errors).toBe(2)
  })
})

describe('engine: rhythm', () => {
  it('the first note starts a count-in; notes during it are ignored', () => {
    let s = playRight(createTest(rhythmCfg, 1), 0)
    expect(s.status).toBe('running')
    expect(s.startedAt).toBe(4000) // beat 0, after four clicks
    expect(s.events).toEqual([])
    s = playNote(s, wrongFor(s), 2000)
    s = playRight(s, 3000)
    expect(s.errors).toBe(0)
    expect(s.index).toBe(0)
    s = playRight(s, 3600) // within half a beat of beat 0
    expect(s.events[0]).toMatchObject({ index: 0, correct: true, offset: -400 })
  })

  it('scores hits by their offset from the beat', () => {
    let s = rhythmFrom(10_000) // beat 0
    expect(s.events[0]!.offset).toBe(0)
    s = playRight(s, 11_040) // beat 1, 40 ms late
    s = playRight(s, 11_950) // beat 2, 50 ms early
    expect(s.events.map((e) => e.offset)).toEqual([0, 40, -50])
    expect(s.index).toBe(3)
  })

  it('a note more than half a beat early is an error and does not advance', () => {
    let s = rhythmFrom(0)
    s = playRight(s, 400) // beat 1 is due at 1000; window opens at 500
    expect(s.index).toBe(1)
    expect(s.errors).toBe(1)
    s = playRight(s, 980)
    expect(s.index).toBe(2)
  })

  it('misses steps whose window closed and moves on by itself', () => {
    let s = rhythmFrom(0)
    s = tick(s, 1499)
    expect(s.index).toBe(1)
    s = tick(s, 2600) // beats 1 (closes 1500) and 2 (closes 2500) missed
    expect(s.index).toBe(3)
    expect(s.outcomes).toEqual(['hit', 'miss', 'miss'])
    expect(s.errors).toBe(2)
    expect(s.events.at(-1)).toMatchObject({ played: null, correct: false, t: 2500 })
  })

  it('wrong notes never advance in rhythm mode, even with onError=advance', () => {
    let s = rhythmFrom(0, { ...rhythmCfg, onError: 'advance' })
    s = playNote(s, wrongFor(s), 1000)
    expect(s.index).toBe(1)
    s = playRight(s, 1100)
    expect(s.outcomes).toEqual(['hit', 'hit'])
  })

  it('finishes after the last step, hit or missed', () => {
    let s = rhythmFrom(0)
    s = tick(s, 25_000)
    expect(s.status).toBe('finished')
    expect(s.outcomes).toHaveLength(25)
    expect(s.endedAt).toBe(24_500)
  })
})

describe('personal-best grouping', () => {
  it('splits names-always tests, rhythm tempo and chords; ignores key and range', () => {
    expect(configKey(countCfg)).toBe('count-25n-treble-notes')
    expect(configKey({ ...countCfg, names: 'always' })).toBe('count-25n-treble-notes-names')
    expect(configKey({ ...countCfg, names: 'hesitate' })).toBe(configKey({ ...countCfg, names: 'off' }))
    expect(configKey(chordCfg)).toBe('count-25n-treble-chords')
    expect(configKey({ ...countCfg, key: 'Eb', low: 40 })).toBe(configKey(countCfg))
    expect(configKey(rhythmCfg)).toBe('rhythm-25n@60-treble-rhythm')
  })
})
