import { Midi as MidiFile } from '@tonejs/midi'
import { nameToMidi } from '../music/notes'
import { BUILTIN_SONGS } from './builtin'
import { accuracyOf, advance, createPlayer, LEAD_S, listen, PLAY_WINDOW_S, press } from './player'
import { barsOfVoice, chordsToFreeLeftHand, joinSections, parseVoice, sectionsOf, songFrom, startChoices, songFromMidi, stepsOf, stepsText, toggleSection, type SongNote } from './song'

const n = (name: string) => nameToMidi(name)!

describe('song format', () => {
  it('parses notes, chords, rests and beats', () => {
    const notes = parseVoice('C4 | E4:0.5 r:0.5 C3+G3:2', 'left', 60)
    expect(notes.map((x) => [x.midi, x.time])).toEqual([
      [n('C4'), 0],
      [n('E4'), 1],
      [n('C3'), 2],
      [n('G3'), 2],
    ])
    expect(notes.every((x) => x.hand === 'left')).toBe(true)
    expect(() => parseVoice('H4', 'right', 60)).toThrow()
  })

  it('groups notes that start together into steps, per chosen hand', () => {
    const notes: SongNote[] = [
      { midi: 48, time: 0, duration: 1, hand: 'left' },
      { midi: 64, time: 0.01, duration: 1, hand: 'right' },
      { midi: 67, time: 1, duration: 1, hand: 'right' },
    ]
    expect(stepsOf(notes, 'both').map((s) => s.notes.map((x) => x.midi))).toEqual([[48, 64], [67]])
    expect(stepsOf(notes, 'right').map((s) => s.notes.map((x) => x.midi))).toEqual([[64], [67]])
    expect(stepsOf(notes, 'left')).toHaveLength(1)
  })

  it('has built-in songs that parse, with both hands', () => {
    expect(BUILTIN_SONGS.length).toBeGreaterThanOrEqual(4)
    for (const song of BUILTIN_SONGS) {
      expect(song.notes.some((x) => x.hand === 'right')).toBe(true)
      expect(song.notes.some((x) => x.hand === 'left')).toBe(true)
    }
  })

  it('reads a MIDI file: two tracks become the two hands, starting at the first note', () => {
    const file = new MidiFile()
    const high = file.addTrack()
    high.addNote({ midi: 72, time: 1, duration: 0.5 })
    high.addNote({ midi: 74, time: 1.5, duration: 0.5 })
    const low = file.addTrack()
    low.addNote({ midi: 48, time: 1, duration: 1 })
    const song = songFromMidi(file.toArray().buffer as ArrayBuffer, 'demo.mid')
    expect(song.title).toBe('demo')
    expect(song.notes.map((x) => [x.midi, x.time, x.hand])).toEqual([
      [48, 0, 'left'],
      [72, 0, 'right'],
      [74, 0.5, 'right'],
    ])
  })
})

describe('chords the right hand cannot reach', () => {
  const leftOf = (right: string, left: string) =>
    stepsOf(chordsToFreeLeftHand([...parseVoice(right, 'right', 60), ...parseVoice(left, 'left', 60)]), 'left').map((s) => s.notes.map((x) => x.midi))

  it('go to the free left hand, everywhere the same chord appears, and the melody stays', () => {
    const chord = [n('B3'), n('D4'), n('F#4')]
    expect(leftOf('r B3+D4+F#4:2 r B3+D4+F#4+F#5:2', 'G2:3 G2:3')).toEqual([[n('G2')], chord, [n('G2')], chord])
  })

  it('go left when a held melody note puts them out of reach', () => {
    const held = [...parseVoice('G5:3', 'right', 60), ...parseVoice('r B3+E4+G4:2', 'right', 60)]
    expect(chordsToFreeLeftHand(held).map((x) => x.hand)).toEqual(['right', 'left', 'left', 'left'])
  })

  it('stay right when they are in reach or the left hand is busy', () => {
    expect(leftOf('r C4+E4+G4:2', 'C3:3')).toEqual([[n('C3')]])
    expect(leftOf('B3+D4+F#4+F#5:2', 'G2:2')).toEqual([[n('G2')]])
  })
})

describe('bars and sections', () => {
  it('finds bar lines in a voice, joining a pickup to the first bar', () => {
    expect(barsOfVoice('C4 D4 E4 F4 | G4:4 |', 60)).toEqual([0, 4])
    expect(barsOfVoice('G3 | C4:4 | D4:4', 60)).toEqual([0, 5])
  })

  it('splits steps into sections of n bars, skipping bars the hand has no notes in', () => {
    const voice = 'C4:4 | D4:4 | r:4 | F4 G4 A4 B4 | C5:4'
    const steps = stepsOf(parseVoice(voice, 'right', 60), 'right')
    const bars = barsOfVoice(voice, 60)
    expect(sectionsOf(steps, bars, 1).map((s) => [s.from, s.to, s.firstBar])).toEqual([
      [0, 1, 1],
      [1, 2, 2],
      [2, 6, 4],
      [6, 7, 5],
    ])
    const two = sectionsOf(steps, bars, 2)
    expect(two.map((s) => [s.from, s.to, s.start, s.end, s.firstBar, s.lastBar])).toEqual([
      [0, 2, 0, 8, 1, 2],
      [2, 6, 8, 16, 3, 4],
      [6, 7, 16, Infinity, 5, 5],
    ])
    expect(sectionsOf(steps, bars, 8)).toHaveLength(1)
  })

  it('without bar lines, every 4 steps make a bar', () => {
    const steps = stepsOf(parseVoice('C4 D4 E4 F4 G4 A4 B4 C5 D5', 'right', 60), 'right')
    expect(sectionsOf(steps, undefined, 1).map((s) => s.to)).toEqual([4, 8, 9])
  })

  it('imports bar lines from a MIDI file, starting at the bar of the first note', () => {
    const file = new MidiFile()
    file.header.setTempo(120)
    file.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4] })
    file.header.update()
    file.addTrack().addNote({ midi: 60, time: 3, duration: 1 }).addNote({ midi: 62, time: 4.5, duration: 1 })
    const song = songFromMidi(file.toArray().buffer as ArrayBuffer, 'x.mid')
    expect(song.bars).toEqual([-1, 1])})
})

describe('several sections at once', () => {
  it('turns sections on and off, in song order', () => {
    expect(toggleSection(0, 2)).toBe(2)
    expect(toggleSection(2, 1)).toBe('1_2')
    expect(toggleSection('1_2', 5)).toBe('1_2_5')
    expect(toggleSection('1_2', 1)).toBe(2)
    expect(toggleSection(2, 2)).toBe(0)
  })

  it('plays them back to back, with no gap where a section is left out', () => {
    const text = 'C4 D4 | E4 F4 | G4 A4'
    const notes = parseVoice(text, 'right', 60)
    const steps = stepsOf(notes, 'both')
    const sections = sectionsOf(steps, barsOfVoice(text, 60), 1)
    const joined = joinSections(notes, steps, [sections[0]!, sections[2]!])
    expect(joined.steps.map((s) => [s.notes[0]!.midi, s.time])).toEqual([
      [n('C4'), 0],
      [n('D4'), 1],
      [n('G4'), 2],
      [n('A4'), 3],
    ])
    expect(joined.indices).toEqual([0, 1, 4, 5])
    expect(joined.notes).toEqual(joined.steps.flatMap((s) => s.notes))
  })
})

describe('start point', () => {
  const right = 'r:4 | r:4 | D4 E4 F#4 G4 | A4:4'
  const song = {
    notes: [...parseVoice(right, 'right', 60), ...parseVoice('C3:4 | C3:4 | D3:4 | D3:4', 'left', 60)],
    bars: barsOfVoice(right, 60),
  }

  it('lists bars to start from, with the first notes of the chosen hand', () => {
    expect(startChoices(song, 'right').map((c) => [c.bar, c.time, c.preview])).toEqual([
      [1, 0, ''],
      [3, 8, 'D4 E4 F#4 G4'],
      [4, 12, 'A4'],
    ])
    expect(startChoices(song, 'left')).toHaveLength(4)
  })

  it('cuts the song before the start, for both hands, and moves it to 0', () => {
    const cut = songFrom(song, 8)
    expect(cut.notes.map((n) => [n.time, n.hand])[0]).toEqual([0, 'right'])
    expect(cut.notes.filter((n) => n.hand === 'left').map((n) => n.time)).toEqual([0, 4])
    expect(cut.bars).toEqual([0, 4])
    expect(songFrom(song, 0)).toBe(song)
  })
})

describe('song as key names', () => {
  it('lists steps by name, chords lowest first, in lines', () => {
    const steps = stepsOf(parseVoice('C4 E4 F#4 G4', 'right', 60).concat(parseVoice('C3+G3', 'left', 60)), 'both')
    expect(stepsText(steps, 3)).toBe('C3+G3+C4 E4 F#4\nG4')
  })
})

describe('song player', () => {
  const steps = stepsOf(
    [
      { midi: 60, time: 0, duration: 1, hand: 'right' },
      { midi: 48, time: 1, duration: 1, hand: 'left' },
      { midi: 64, time: 1, duration: 1, hand: 'right' },
      { midi: 67, time: 2, duration: 1, hand: 'right' },
    ],
    'both',
  )

  it('wait mode: the first key starts; the song stops at each step until its keys are pressed', () => {
    let s = createPlayer(steps, 'wait')
    expect(s.position).toBe(-LEAD_S)
    s = press(s, 99)
    expect(s.status).toBe('playing')
    expect(s.wrong).toBe(0)
    s = advance(s, 10)
    expect(s.position).toBe(0)
    s = press(s, 62)
    expect(s.wrong).toBe(1)
    s = press(s, 60)
    expect(s.index).toBe(1)
    s = advance(s, 10)
    expect(s.position).toBe(1)
    s = press(s, 64)
    expect(s.index).toBe(1)
    s = press(s, 48)
    s = press(s, 67)
    expect(s.status).toBe('finished')
    expect(accuracyOf(s)).toBe(75)
    expect(s.marks).toEqual(['slip', 'hit', 'hit'])
  })

  it('play mode: keeps time, scores offsets and misses steps that pass', () => {
    let s = press(createPlayer(steps, 'play'), 0)
    s = advance(s, LEAD_S + 0.05)
    s = press(s, 60)
    expect(s.offsets).toEqual([50])
    s = advance(s, 0.5)
    s = press(s, 64)
    expect(s.wrong).toBe(1)
    s = advance(s, 1 + PLAY_WINDOW_S)
    expect(s.misses).toBe(1)
    expect(s.index).toBe(2)
    s = advance(s, 5)
    expect(s.status).toBe('finished')
    expect(s.misses).toBe(2)
    expect(s.marks).toEqual(['hit', 'missed', 'missed'])
  })

  it('listening: steps pass as played on time, nothing is scored, keys are ignored', () => {
    let s = listen(steps, 'wait')
    expect(s.status).toBe('playing')
    s = advance(s, LEAD_S + 1)
    expect(s.index).toBe(2)
    s = press(s, 99)
    expect(s.wrong).toBe(0)
    s = advance(s, 5)
    expect(s.status).toBe('finished')
    expect(s.marks).toEqual(['hit', 'hit', 'hit'])
    expect(s.hits + s.misses + s.wrong).toBe(0)
  })
})
