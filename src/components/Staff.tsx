import { shallow, useSelector } from '@tanstack/react-store'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { midiToName } from '../lib/music/notes'
import type { KeyName } from '../lib/music/keys'
import type { Clef, Names } from '../lib/test/config'
import type { TestState } from '../lib/test/engine'
import { revealTestName, testStore } from '../state/testStore'
import { drawLine, type DrawnLine } from './staffRender'
import { restartAnimation } from '../lib/restartAnimation'

const SVG_NS = 'http://www.w3.org/2000/svg'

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

export function Staff({
  clef,
  musicKey,
  names,
  hesitateMs,
}: {
  clef: Clef
  musicKey: KeyName
  names: Names
  hesitateMs: number
}) {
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
    const d = drawLine(hostRef.current, current, clef, musicKey, names !== 'off', perLine)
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
    drawLine(nextRef.current, next, clef, musicKey, names === 'always', perLine)
  }, [next, clef, musicKey, names, perLine, fontReady])

  const revealFor = useRef('')
  const revealTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(revealTimer.current), [])
  function reveal(el: SVGGElement | undefined) {
    el?.classList.add('reveal')
  }

  const lastSeq = useRef(0)
  function applyState(s: TestState, initial = false) {
    const d = drawn.current
    if (!d) return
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
          revealTestName()
        }, hesitateRef.current + countIn)
      }
    }
    const x = d.noteXs[rel]
    if (caret.current) {
      caret.current.style.opacity = x === undefined || s.status === 'finished' ? '0' : '1'
      if (x !== undefined) {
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
      for (const el of d.noteEls[err.index - start] ?? []) restartAnimation(el, 'error')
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
      {clef !== 'grand' && <div ref={nextRef} className="staff-line staff-next" aria-hidden />}
      <div ref={playedRef} className="played-hint" aria-live="polite" />
    </div>
  )
}
