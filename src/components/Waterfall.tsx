import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { isBlackKey, midiToName, pitchClass } from '../lib/music/notes'
import type { PlayerState } from '../lib/songs/player'
import { handPlays, type HandChoice, type SongNote } from '../lib/songs/song'
import { useKeyboardLayout } from './keyboardLayout'

/** Height of one second of song, in px. */
/** The falling notes always show this much of the song, whatever their height: the lead-in and a beat. */
const WINDOW_S = 3
/** The wheel looks ahead at this rate (pixels of wheel per second of song), at any height. */
const WHEEL_PX_PER_S = 150
const DEFAULT_HEIGHT = 480
const MIN_HEIGHT = 160
/** Kept free under the falling notes when sizing them to the window: the keys and some air. */
const FIT_BELOW = 140
const HEIGHT_KEY = 'monkeypiano:waterfall-height:v1'

export interface WaterfallHandle {
  draw: (s: PlayerState) => void
}

/**
 * Falling notes: each note is a bar over its key that reaches the keyboard when it's due.
 * Drawn on a canvas, every frame, by the player page (`draw`). Uses the same key layout as the
 * on-screen piano below it, so the bars line up with the keys.
 *
 * Scrolling up over it looks ahead in the song while it plays on; scrolling back down (or a
 * double click) returns to now. Its bottom-right corner drags it taller; the height is kept.
 */
export const Waterfall = forwardRef<
  WaterfallHandle,
  { low: number; high: number; notes: SongNote[]; hands: HandChoice; /** Name on each bar. */ names: boolean }
>(function Waterfall({ low, high, notes, hands, names }, ref) {
  const { ref: wrapRef, whites, keyW, blackW, blackLeft } = useKeyboardLayout(low, high, 40)
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const width = whites.length * keyW
  const height = useRef(DEFAULT_HEIGHT)
  /** How far ahead of now the view is, in song seconds (0 = the bars meet the keys). */
  const ahead = useRef(0)
  const lastPosition = useRef(-Infinity)
  const songEnd = notes.reduce((a, n) => Math.max(a, n.time + n.duration), 0)

  // Height: as last dragged, followed as it's dragged. Never dragged: what the window has left
  // above the keyboard, so the staff, the falling notes and the keys fit one screen.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const saved = Number(localStorage.getItem(HEIGHT_KEY))
    const fit = () => {
      const room = window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - FIT_BELOW
      el.style.height = `${Math.round(Math.min(DEFAULT_HEIGHT, Math.max(MIN_HEIGHT, room)))}px`
      height.current = el.clientHeight // so the observer below doesn't keep it as a drag
    }
    if (saved > 0) el.style.height = `${saved}px`
    else {
      fit()
      // Again once the staff above is drawn (it waits for the music font) and has its height.
      void document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(fit)))
    }
    height.current = el.clientHeight
    const ro = new ResizeObserver(() => {
      if (el.clientHeight === height.current) return
      height.current = el.clientHeight
      localStorage.setItem(HEIGHT_KEY, String(el.offsetHeight))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // The wheel moves the view ahead or back; at "now", scrolling down scrolls the page.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const next = Math.min(Math.max(0, songEnd), Math.max(0, ahead.current - e.deltaY / WHEEL_PX_PER_S))
      if (next === ahead.current) return
      e.preventDefault()
      ahead.current = next
    }
    const onDblClick = () => (ahead.current = 0)
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('dblclick', onDblClick)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('dblclick', onDblClick)
    }
  }, [songEnd])
  useEffect(() => void (ahead.current = 0), [notes])

  useImperativeHandle(
    ref,
    () => ({
      draw(s) {
        const c = canvas.current
        const ctx = c?.getContext('2d')
        if (!c || !ctx) return
        const H = height.current
        const pxPerS = H / WINDOW_S
        const dpr = window.devicePixelRatio || 1
        if (c.width !== Math.round(width * dpr) || c.height !== Math.round(H * dpr)) {
          c.width = Math.round(width * dpr)
          c.height = Math.round(H * dpr)
        }
        // Starting over brings the view back to now.
        if (s.position < lastPosition.current - 0.5) ahead.current = 0
        lastPosition.current = s.position
        const view = s.position + ahead.current
        const shown = ahead.current > 0.05 ? ahead.current.toFixed(1) : '0'
        if (box.current && box.current.dataset.ahead !== shown) box.current.dataset.ahead = shown

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, width, H)
        const css = getComputedStyle(c)
        const color = (v: string) => css.getPropertyValue(v).trim()
        const [main, correct, dim, guide, bg, sub] = [
          color('--main'),
          color('--correct'),
          color('--dim'),
          color('--surface'),
          color('--bg'),
          color('--sub'),
        ]
        const font = color('--figures') || 'monospace'

        // A faint line at every C, like the octave marks on a keyboard.
        ctx.fillStyle = guide
        whites.forEach((m, i) => pitchClass(m) === 0 && ctx.fillRect(i * keyW, 0, 1, H))

        ctx.font = `600 10px ${font}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        const doneBefore = s.steps[s.index]?.time ?? Infinity
        for (const n of notes) {
          const bottom = H - (n.time - view) * pxPerS
          const top = bottom - Math.max(n.duration * pxPerS, 8)
          if (bottom < 0 || top > H) continue
          const black = isBlackKey(n.midi)
          const x = black ? blackLeft(n.midi) + 1 : whites.indexOf(n.midi) * keyW + 2
          const w = black ? blackW - 2 : keyW - 4
          const mine = handPlays(hands, n.hand)
          ctx.globalAlpha = !mine ? 0.45 : n.time < doneBefore - 0.03 || s.pending.includes(n.midi) ? 0.3 : 1
          ctx.fillStyle = !mine ? dim : n.hand === 'right' ? main : correct
          ctx.beginPath()
          ctx.roundRect(x, top, w, bottom - top, 4)
          ctx.fill()
          if (names && bottom - top >= 14) {
            // At the bar's lower end, the part that reaches the key first.
            ctx.fillStyle = bg
            ctx.fillText(midiToName(n.midi).replace('#', '♯'), x + w / 2, bottom - 2, w) // taste-skill-ignore: the sharp sign
          }
        }
        ctx.globalAlpha = 1

        if (ahead.current > 0.05) {
          // Looking ahead: say how far, and how to come back.
          ctx.fillStyle = bg
          ctx.globalAlpha = 0.85
          ctx.fillRect(0, H - 26, width, 26)
          ctx.globalAlpha = 1
          ctx.fillStyle = sub
          ctx.font = `500 12px ${font}`
          ctx.textBaseline = 'middle'
          ctx.fillText(
            `▲ ${ahead.current.toFixed(1)} s ahead · scroll down or double-click to come back`,
            width / 2,
            H - 13,
          )
        }
      },
    }),
    [notes, hands, names, whites, keyW, blackW, blackLeft, width],
  )

  return (
    <div className="waterfall-wrap" ref={wrapRef}>
      <div className="waterfall-box" ref={box} style={{ width }} data-testid="waterfall-box">
        <canvas ref={canvas} className="waterfall" data-testid="waterfall" />
      </div>
    </div>
  )
})
