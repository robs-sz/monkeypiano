import { onNote } from './bus'
import { codeToMidi, handleKeyDown, keyboardStore, setKeyboardOctave } from './keyboard'
import { DUPLICATE_MS, isDuplicate, parseNoteOn } from './midi'

describe('parseNoteOn', () => {
  it('accepts note-on on any channel', () => {
    expect(parseNoteOn(new Uint8Array([0x90, 60, 100]))).toBe(60)
    expect(parseNoteOn(new Uint8Array([0x9f, 61, 1]))).toBe(61)
  })
  it('ignores velocity-0 note-on, note-off and other messages', () => {
    expect(parseNoteOn(new Uint8Array([0x90, 60, 0]))).toBeNull()
    expect(parseNoteOn(new Uint8Array([0x80, 60, 64]))).toBeNull()
    expect(parseNoteOn(new Uint8Array([0xb0, 64, 127]))).toBeNull()
    expect(parseNoteOn(new Uint8Array([0xfe]))).toBeNull()
    expect(parseNoteOn(null)).toBeNull()
  })
})

describe('duplicate note-ons', () => {
  it('counts the same note twice within the window once (layer mode, two ports)', () => {
    const last = new Map<number, number>()
    expect(isDuplicate(last, 60, 1000)).toBe(false)
    expect(isDuplicate(last, 60, 1002)).toBe(true) // second channel of a layer
    expect(isDuplicate(last, 64, 1003)).toBe(false) // another note: a chord
    expect(isDuplicate(last, 60, 1002 + DUPLICATE_MS)).toBe(false) // pressed again
  })
})

describe('computer keyboard', () => {
  afterEach(() => setKeyboardOctave(4))

  it('maps codes to notes', () => {
    expect(codeToMidi('KeyA', 4)).toBe(60)
    expect(codeToMidi('KeyW', 4)).toBe(61)
    expect(codeToMidi('KeyK', 4)).toBe(72)
    expect(codeToMidi('KeyA', 3)).toBe(48)
    expect(codeToMidi('KeyQ', 4)).toBeNull()
  })

  it('emits notes, shifts octaves and ignores repeats/modifiers', () => {
    const got: number[] = []
    const off = onNote((m) => got.push(m))
    handleKeyDown(new KeyboardEvent('keydown', { code: 'KeyD' }))
    handleKeyDown(new KeyboardEvent('keydown', { code: 'KeyD', repeat: true }))
    handleKeyDown(new KeyboardEvent('keydown', { code: 'KeyD', metaKey: true }))
    handleKeyDown(new KeyboardEvent('keydown', { code: 'KeyZ' }))
    expect(keyboardStore.state.octave).toBe(3)
    handleKeyDown(new KeyboardEvent('keydown', { code: 'KeyA' }))
    off()
    expect(got).toEqual([64, 48])
  })
})
