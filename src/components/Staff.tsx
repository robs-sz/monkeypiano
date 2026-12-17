import { shallow, useSelector } from '@tanstack/react-store'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { midiToName } from '../lib/music/notes'
import type { KeyName } from '../lib/music/keys'
import type { Clef, Names } from '../lib/test/config'
import type { TestState } from '../lib/test/engine'
import { revealTestName, testStore } from '../state/testStore'
import { drawLine, type DrawnLine } from './staffRender'

const SVG_NS = 'http://www.w3.org/2000/svg'

const labelLines = (steps: { notes: unknown[] }[]) => Math.max(1, ...steps.map((s) => s.notes.length))

/** 12 steps per line, or 6 on a phone so the notes stay large enough to read. */
const NARROW = '(max-width: 640px)'
export function useNotesPerLine(): number {
  const narrow = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(NARROW)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(NARROW).matches,
  )
  return narrow ? 6 : 12
}

/** Wait for the Bravura music font before the first draw, or glyphs render as boxes. */
export function useMusicFontReady() {
  const [ready, setReady] = useState(() => document.fonts?.check?.('30px Bravura') ?? true)
  useEffect(() => {
    if (ready || !document.fonts) return
    let alive = true
    document.fonts.load('30px Bravura').finally(() => alive && setReady(true))
    return () => {
      alive = false
    }
  }, [ready])
  return ready
}

/**
 * The current line of notes (interactive) and the next line (dimmed preview).
 * Re-renders only when the visible line changes; per-note feedback is applied to the
 * SVG directly from a store subscription.
 */
export function Staff({
  clef,
  musicKey,
  names,
  hesitateMs,
}: {
  clef: Clef
  musicKey: KeyName
  /** Note-name helper: hidden, shown after hesitating (or a wrong note), or always shown. */
  names: Names
  hesitateMs: number
}) {
  // Read from the store subscription, which is created once.
  const namesRef = useRef(names)
  namesRef.current = names
  const hesitateRef = useRef(hesitateMs)
  hesitateRef.current = hesitateMs
  const perLine = useNotesPerLine()
  const perLineRef = useRef(perLine)
  perLineRef.current = perLine
  const line = useSelector(testStore, (s) => Math.floor(s.index / perLine))
  const current = useSelector(testStore, (s) => s.steps.slice(line * perLine, (line + 1) * perLine), {
    compare: shallow,
  })
  const next = useSelector(
    testStore,
    (s) => s.steps.slice((line + 1) * perLine, (line + 2) * perLine),
    { compare: shallow },
  )
  const fontReady = useMusicFontReady()

  const hostRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLDivElement>(null)
  const drawn = useRef<DrawnLine | null>(null)
  const caret = useRef<SVGRectElement | null>(null)
  const playedRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!fontReady || !hostRef.current) return
    const d = drawLine(hostRef.current, current, clef, musicKey, names === 'off' ? 0 : labelLines(current), perLine)
    drawn.current = d
    const rect = document.createElementNS(SVG_NS, 'rect')
    rect.setAttribute('class', 'caret')
    rect.setAttribute('width', '36')
    rect.setAttribute('rx', '6')
    rect.setAttribute('y', String(d.top))
    rect.setAttribute('height', String(d.bottom - d.top))
    d.svg.insertBefore(rect, d.svg.firstChild)
    caret.current = rect
    d.noteEls.flat().forEach((el) => el.classList.add('mp-note'))
    revealFor.current = ''
    applyState(testStore.state, true)
  }, [current, clef, musicKey, names, perLine, fontReady])

  useLayoutEffect(() => {
    if (!fontReady || !nextRef.current) return
    drawLine(nextRef.current, next, clef, musicKey, names === 'always' ? labelLines(next) : 0, perLine)
  }, [next, clef, musicKey, names, perLine, fontReady])

  // Hesitation helper: the current step's name appears after a pause or a wrong note.
  const revealFor = useRef('') // step (and start) the timer is running for
  const revealTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(revealTimer.current), [])
  function reveal(el: SVGGElement | undefined) {
    el?.classList.add('reveal')
  }

  // Imperative per-note feedback: no React render on the hot path.
  const lastSeq = useRef(0)
  function applyState(s: TestState, initial = false) {
    const d = drawn.current
    if (!d) return
    // Exposed for E2E tests and debugging; cheap to set.
    if (rootRef.current) rootRef.current.dataset.currentMidi = s.steps[s.index]?.notes.map((n) => n.midi).join(',') ?? ''
    const start = Math.floor(s.index / perLineRef.current) * perLineRef.current
    const rel = s.index - start
    d.noteEls.forEach((els, i) =>
      els.forEach((el) => {
        el.classList.toggle('done', i < rel && s.outcomes[start + i] === 'hit')
        el.classList.toggle('missed', i < rel && s.outcomes[start + i] === 'miss')
        el.classList.toggle('current', i === rel && s.status !== 'finished')
      }),
    )
    d.labelEls.forEach((el, i) => el.classList.toggle('current', i === rel && s.status !== 'finished'))
    // Keyed on the start too, so the timer restarts when a test starts (and, in rhythm mode,
    // waits out the count-in: step 0 isn't due before beat 0).
    const revealKey = `${s.startedAt}:${s.index}`
    if (namesRef.current === 'hesitate' && revealFor.current !== revealKey) {
      revealFor.current = revealKey
      clearTimeout(revealTimer.current)
      d.labelEls.forEach((el) => el.classList.remove('reveal'))
      if (s.status !== 'finished') {
        const label = d.labelEls[rel]
        const countIn = Math.max(0, (s.startedAt ?? 0) - performance.now())
        revealTimer.current = setTimeout(() => {
          reveal(label)
          revealTestName() // a pause-reveal counts toward weak notes; error-reveals don't (the error already does)
        }, hesitateRef.current + countIn)
      }
    }
    const x = d.noteXs[rel]
    if (caret.current) {
      caret.current.style.opacity = x === undefined || s.status === 'finished' ? '0' : '1'
      if (x !== undefined) {
        // Jump without animating when a new line is drawn.
        caret.current.style.transition = initial ? 'none' : ''
        caret.current.setAttribute('x', String(x - 18))
        const [noteTop, noteBottom] = d.noteYs[rel]!
        const y = Math.min(d.top, noteTop - 16)
        caret.current.setAttribute('y', String(y))
        caret.current.setAttribute('height', String(Math.max(d.bottom, noteBottom + 16) - y))
      }
    }
    const err = s.lastError
    if (err && err.seq !== lastSeq.current) {
      lastSeq.current = err.seq
      if (err.index === s.index && namesRef.current === 'hesitate') reveal(d.labelEls[rel])
      for (const el of d.noteEls[err.index - start] ?? []) {
        el.classList.remove('error')
        void el.getBoundingClientRect() // restart the animation
        el.classList.add('error')
      }
      if (playedRef.current) {
        playedRef.current.textContent = `played ${midiToName(err.played)}`
        playedRef.current.classList.remove('show')
        void playedRef.current.offsetWidth
        playedRef.current.classList.add('show')
      }
    }
    if (!err) lastSeq.current = 0
  }

  useEffect(() => {
    const sub = testStore.subscribe((s) => applyState(s))
    return () => sub.unsubscribe()
  }, [])

  return (
    <div className={`staff names-${names}`} data-testid="staff" ref={rootRef}>
      <div ref={hostRef} className="staff-line" data-testid="staff-current" />
      {/* The grand staff is too tall to preview the next line without pushing the piano off-screen. */}
      {clef !== 'grand' && <div ref={nextRef} className="staff-line staff-next" aria-hidden />}
      <div ref={playedRef} className="played-hint" aria-live="polite" />
    </div>
  )
}
