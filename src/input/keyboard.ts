import { createStore } from '@tanstack/react-store'
import { emitNote } from './bus'

const CODE_TO_OFFSET: Record<string, number> = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7,
  KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14,
}

export const KEY_LETTERS: { letter: string; offset: number }[] = Object.entries(CODE_TO_OFFSET).map(([code, offset]) => ({
  letter: code.replace('Key', '').toLowerCase(),
  offset,
}))

export const keyboardStore = createStore({ octave: 4 })

export const setKeyboardOctave = (octave: number) =>
  keyboardStore.setState(() => ({ octave: Math.min(7, Math.max(1, octave)) }))

export function codeToMidi(code: string, octave: number): number | null {
  const off = CODE_TO_OFFSET[code]
  return off === undefined ? null : (octave + 1) * 12 + off
}

function isTypingTarget(t: EventTarget | null) {
  return t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
}

export function handleKeyDown(e: KeyboardEvent): boolean {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return false
  const { octave } = keyboardStore.state
  if (e.code === 'KeyZ') return setKeyboardOctave(octave - 1), true
  if (e.code === 'KeyX') return setKeyboardOctave(octave + 1), true
  const midi = codeToMidi(e.code, octave)
  if (midi === null) return false
  emitNote(midi, 'keyboard', e.timeStamp || performance.now())
  return true
}

export function installComputerKeyboard(): () => void {
  const listener = (e: KeyboardEvent) => {
    if (handleKeyDown(e)) e.preventDefault()
  }
  window.addEventListener('keydown', listener)
  return () => window.removeEventListener('keydown', listener)
}
