import { useLayoutEffect, useRef } from 'react'
import type { Step } from '../lib/music/generate'
import { isBlackKey } from '../lib/music/notes'
import type { Fingering } from '../lib/songs/fingering'
import type { StepMark } from '../lib/songs/player'
import type { SongStep } from '../lib/songs/song'
import type { Clef } from '../lib/test/config'
import { useMusicFontReady, useNotesPerLine } from './Staff'
import { drawLine, type DrawnLine } from './staffRender'
import { restartAnimation } from '../lib/restartAnimation'

export function clefFor(steps: SongStep[]): Clef {
  const pitches = steps.flatMap((s) => s.notes.map((n) => n.midi))
  if (pitches.every((m) => m >= 55)) return 'treble'
  if (pitches.every((m) => m <= 64)) return 'bass'
  return 'grand'
}

const byPitch = (s: SongStep) => [...s.notes].sort((a, b) => a.midi - b.midi)
const toStep = (s: SongStep): Step => ({
  notes: byPitch(s).map((n) => ({ midi: n.midi, spelling: isBlackKey(n.midi) ? ('sharp' as const) : ('natural' as const) })),
})

const SCORE_HEIGHT_KEY = 'monkeypiano:score-height:v1'

export function SongStaff({
  steps,
  index,
  clef,
  marks,
  wrong,
  names,
  fingers,
  expanded,
  focus,
}: {
  steps: SongStep[]
  index: number
  clef: Clef
  marks: readonly (StepMark | undefined)[]
  wrong: number
  names: boolean
  fingers?: Fingering
  expanded: boolean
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
  const drawFor = expanded ? -1 : shown[0]!

  useLayoutEffect(() => {
    if (!fontReady) return
    drawn.current.clear()
    shown.forEach((l, i) => {
      const host = hosts.current[i]
      if (!host) return
      const part = steps.slice(l * perLine, (l + 1) * perLine)
      const partFingers = fingers && part.map((s) => byPitch(s).map((n) => fingers.get(n)))
      const d = drawLine(host, part.map(toStep), clef, 'C', names, perLine, partFingers)
      d.noteEls.flat().forEach((el) => el.classList.add('mp-note'))
      drawn.current.set(l, d)
    })
  }, [steps, drawFor, lineCount, perLine, clef, fontReady, names, fingers])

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

  useLayoutEffect(() => {
    const el = hosts.current[line]
    if (!expanded || !box.current || !el) return
    box.current.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' })
  }, [expanded, line])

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
      shownWrong.current = wrong
      return
    }
    shownWrong.current = wrong
    drawn.current.get(line)?.noteEls[index - line * perLine]?.forEach((el) => restartAnimation(el, 'error'))
  }, [wrong, index, line, perLine])

  return (
    <div
      ref={box}
      className={`staff ${names || fingers ? 'names-always' : 'names-off'} song-staff${expanded ? ' expanded' : ''}`}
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
