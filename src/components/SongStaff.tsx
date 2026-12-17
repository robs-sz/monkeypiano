import { useLayoutEffect, useRef } from 'react'
import type { Step } from '../lib/music/generate'
import { isBlackKey } from '../lib/music/notes'
import type { StepMark } from '../lib/songs/player'
import type { SongStep } from '../lib/songs/song'
import type { Clef } from '../lib/test/config'
import { useMusicFontReady, useNotesPerLine } from './Staff'
import { drawLine, type DrawnLine } from './staffRender'

/** Treble or bass if every note fits it (with a few ledger lines), else the grand staff. */
export function clefFor(steps: SongStep[]): Clef {
  const pitches = steps.flatMap((s) => s.notes.map((n) => n.midi))
  if (pitches.every((m) => m >= 55)) return 'treble'
  if (pitches.every((m) => m <= 64)) return 'bass'
  return 'grand'
}

const toStep = (s: SongStep): Step => ({
  notes: s.notes
    .map((n) => ({ midi: n.midi, spelling: isBlackKey(n.midi) ? ('sharp' as const) : ('natural' as const) }))
    .sort((a, b) => a.midi - b.midi),
})

const SCORE_HEIGHT_KEY = 'monkeypiano:score-height:v1'

/**
 * The song's notes on a staff, one line at a time, with the current step highlighted: the
 * same notes that fall onto the keys, so you learn to read them. Played steps turn green, or
 * red when missed or played after a wrong key; the current step shakes on each wrong key.
 *
 * Expanded, every line is shown in a scrollable score (with `focus`, the section being practised
 * stands out): scroll ahead freely while the song plays;
 * it only scrolls itself when the current step moves to a new line.
 */
export function SongStaff({
  steps,
  index,
  clef,
  marks,
  wrong,
  names,
  expanded,
  focus,
}: {
  steps: SongStep[]
  index: number
  clef: Clef
  /** Per step, how it went; empty for steps not played yet (or outside the section). */
  marks: readonly (StepMark | undefined)[]
  /** Wrong keys so far; each new one shakes the current step. */
  wrong: number
  /** Show each note's name above it. */
  names: boolean
  /** Show every line, scrollable, instead of only the current one. */
  expanded: boolean
  /** Steps [from, to) being practised; the others are dimmed. */
  focus?: readonly [number, number]
}) {
  const perLine = Math.min(8, useNotesPerLine())
  const fontReady = useMusicFontReady()
  const box = useRef<HTMLDivElement>(null)
  const hosts = useRef<(HTMLDivElement | null)[]>([])
  const drawn = useRef(new Map<number, DrawnLine>())
  const line = Math.floor(index / perLine)
  const lineCount = Math.max(1, Math.ceil(steps.length / perLine))
  const shown = expanded ? Array.from({ length: lineCount }, (_, i) => i) : [Math.min(line, lineCount - 1)]
  // Collapsed, the drawing follows the current line; expanded, it's drawn once (`shown` follows from these).
  const drawFor = expanded ? -1 : shown[0]!

  useLayoutEffect(() => {
    if (!fontReady) return
    drawn.current.clear()
    shown.forEach((l, i) => {
      const host = hosts.current[i]
      if (!host) return
      const part = steps.slice(l * perLine, (l + 1) * perLine).map(toStep)
      const labels = names ? Math.max(1, ...part.map((s) => s.notes.length)) : 0
      const d = drawLine(host, part, clef, 'C', labels, perLine)
      d.noteEls.flat().forEach((el) => el.classList.add('mp-note'))
      drawn.current.set(l, d)
    })
  }, [steps, drawFor, lineCount, perLine, clef, fontReady, names])

  useLayoutEffect(() => {
    drawn.current.forEach((d, l) => {
      d.noteEls.forEach((els, i) =>
        els.forEach((el) => {
          const mark = marks[l * perLine + i]
          el.classList.toggle('done', mark === 'hit')
          el.classList.toggle('missed', mark === 'slip' || mark === 'missed')
          el.classList.toggle('current', l * perLine + i === index)
          el.classList.toggle('outside', !!focus && (l * perLine + i < focus[0] || l * perLine + i >= focus[1]))
        }),
      )
      d.labelEls.forEach((el, i) => el.classList.toggle('current', l * perLine + i === index))
    })
  })

  // Expanded: bring the current line into view when the song reaches it (or the score opens).
  useLayoutEffect(() => {
    const el = hosts.current[line]
    if (!expanded || !box.current || !el) return
    box.current.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' })
  }, [expanded, line])

  // The score's height, as you last dragged it (its corner), kept for next time.
  useLayoutEffect(() => {
    const el = box.current
    if (!expanded || !el) return
    const saved = Number(localStorage.getItem(SCORE_HEIGHT_KEY))
    if (saved > 0) el.style.height = `${saved}px`
    const ro = new ResizeObserver(() => {
      if (el.style.height) localStorage.setItem(SCORE_HEIGHT_KEY, String(Math.round(el.offsetHeight)))
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
      el.style.height = ''
    }
  }, [expanded])

  const shownWrong = useRef(wrong)
  useLayoutEffect(() => {
    if (wrong <= shownWrong.current) {
      shownWrong.current = wrong // a restart resets the count
      return
    }
    shownWrong.current = wrong
    drawn.current.get(line)?.noteEls[index - line * perLine]?.forEach((el) => {
      el.classList.remove('error')
      void el.getBoundingClientRect()
      el.classList.add('error')
    })
  }, [wrong, index, line, perLine])

  return (
    <div
      ref={box}
      className={`staff ${names ? 'names-always' : 'names-off'} song-staff${expanded ? ' expanded' : ''}`}
      data-testid="song-staff"
    >
      {shown.map((l, i) => (
        <div
          key={expanded ? l : 'line'}
          ref={(el) => void (hosts.current[i] = el)}
          className={l === line && expanded ? 'staff-line current-line' : 'staff-line'}
        />
      ))}
    </div>
  )
}
