import { useLayoutEffect, useRef, useState } from 'react'
import { isBlackKey, MIDI_MAX, MIDI_MIN, pitchClass } from '../lib/music/notes'

/**
 * Lays out an on-screen keyboard at a natural key size: the range [low, high] (padded to whole
 * octaves, C to C) in the middle, and as many extra keys on both sides as the container fits, so
 * it reads like a real keyboard instead of one octave stretched across the screen. Keys only
 * shrink when the range itself is wider than the container.
 */
export function useKeyboardLayout(low: number, high: number, keyWidth: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, ...layoutKeys(low, high, keyWidth, width) }
}

const prevWhite = (m: number) => (isBlackKey(m - 1) ? m - 2 : m - 1)
const nextWhite = (m: number) => (isBlackKey(m + 1) ? m + 2 : m + 1)

/** Pure part of the layout, for tests. `width` 0 means not measured yet: range only. */
export function layoutKeys(low: number, high: number, keyWidth: number, width: number) {
  let from = Math.max(MIDI_MIN, low - pitchClass(low))
  let to = Math.min(MIDI_MAX, Math.max(high + ((12 - pitchClass(high)) % 12), from + 12))
  const whitesIn = (a: number, b: number) => {
    let n = 0
    for (let m = a; m <= b; m++) if (!isBlackKey(m)) n++
    return n
  }
  const rangeWhites = whitesIn(from, to)
  const fit = width > 0 ? Math.floor(width / keyWidth) : rangeWhites
  let extra = Math.max(0, fit - rangeWhites)
  // Alternate sides so the range stays centred; stop at the ends of a real piano.
  for (let side = 0; extra > 0; side++) {
    if (side % 2 === 0 && from > MIDI_MIN) from = prevWhite(from)
    else if (to < MIDI_MAX) to = nextWhite(to)
    else if (from > MIDI_MIN) from = prevWhite(from)
    else break
    extra--
  }
  const keys = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const whites = keys.filter((k) => !isBlackKey(k))
  const keyW = width > 0 ? Math.min(keyWidth, width / whites.length) : keyWidth
  /** Left edge of a black key, in px, given its MIDI number. */
  const blackLeft = (m: number) => whites.filter((w) => w < m).length * keyW - keyW * 0.3
  return { keys, whites, keyW, blackW: keyW * 0.6, blackLeft }
}
