import { Accidental, Formatter, GhostNote, Renderer, Stave, StaveConnector, StaveNote, Voice, type Note } from 'vexflow/bravura'
import type { Step } from '../lib/music/generate'
import { keyAccidentals, type KeyName } from '../lib/music/keys'
import { accidentalGlyph, spell, targetName, toVexKey, type Target } from '../lib/music/notes'
import { GRAND_SPLIT, type Clef } from '../lib/test/config'

const WIDTH_PER_LINE = 820
const staffWidth = (perLine: number) => Math.round(140 + ((WIDTH_PER_LINE - 140) * perLine) / 12)
const PAD_X = 10
const STAVE_TOP = 6
const GRAND_GAP = 100
const labelSpace = (lines: number) => Math.max(0, lines * 14 - 22)
const STAVE_OPTIONS = { spaceAboveStaffLn: 2.5 }
const LABEL_LINE = 14
const SVG_NS = 'http://www.w3.org/2000/svg'

export interface DrawnLine {
  svg: SVGSVGElement
  noteEls: SVGElement[][]
  labelEls: SVGGElement[]
  noteXs: number[]
  noteYs: [number, number][]
  top: number
  bottom: number
  height: number
}

const staffFor = (clef: Clef, t: Target): 'treble' | 'bass' =>
  clef === 'grand' ? (t.midi >= GRAND_SPLIT ? 'treble' : 'bass') : clef

function makeNote(notes: Target[], clef: 'treble' | 'bass', key: KeyName): StaveNote {
  const n = new StaveNote({ keys: notes.map(toVexKey), duration: 'w', clef })
  const keyAcc = keyAccidentals(key)
  notes.forEach((t, i) => {
    const acc = accidentalGlyph(t, keyAcc[spell(t).letter])
    if (acc) n.addModifier(new Accidental(acc), i)
  })
  return n
}

function voiceOf(notes: Note[]): Voice {
  return new Voice({ numBeats: Math.max(1, notes.length) * 4, beatValue: 4 }).setMode(Voice.Mode.SOFT).addTickables(notes)
}

export function drawLine(
  host: HTMLElement,
  steps: Step[],
  clef: Clef,
  key: KeyName,
  names: boolean,
  perLine: number,
  fingers?: (number | undefined)[][],
): DrawnLine {
  const labels = names || !!fingers
  const STAFF_WIDTH = staffWidth(perLine)
  host.replaceChildren()
  const grand = clef === 'grand'
  const named = steps.map((step) => ({
    up: grand ? step.notes.filter((t) => staffFor(clef, t) === 'treble') : step.notes,
    down: grand ? step.notes.filter((t) => staffFor(clef, t) === 'bass') : [],
  }))
  const above = labels ? Math.max(1, ...named.map((n) => n.up.length)) : 0
  const below = labels ? Math.max(0, ...named.map((n) => n.down.length)) : 0
  const staveTop = STAVE_TOP + labelSpace(above)
  let height = (grand ? 222 : 126) + labelSpace(above) + labelSpace(below)
  const renderer = new Renderer(host as HTMLDivElement, Renderer.Backends.SVG)
  renderer.resize(STAFF_WIDTH, height)
  const ctx = renderer.getContext()
  ctx.setFillStyle('currentColor')
  ctx.setStrokeStyle('currentColor')

  const width = STAFF_WIDTH - PAD_X * 2
  const staves: Stave[] = []
  const top = new Stave(PAD_X, staveTop, width, STAVE_OPTIONS).addClef(grand ? 'treble' : clef)
  staves.push(top)
  if (grand) staves.push(new Stave(PAD_X, staveTop + GRAND_GAP, width, STAVE_OPTIONS).addClef('bass'))
  if (key !== 'C') staves.forEach((s) => s.addKeySignature(key))
  if (grand) {
    const start = Math.max(...staves.map((s) => s.getNoteStartX()))
    staves.forEach((s) => s.setNoteStartX(start))
  }
  staves.forEach((s) => s.setContext(ctx).draw())
  if (grand) {
    new StaveConnector(staves[0]!, staves[1]!).setType('brace').setContext(ctx).draw()
    new StaveConnector(staves[0]!, staves[1]!).setType('singleLeft').setContext(ctx).draw()
  }

  const parts = steps.map((step) => {
    const upper = step.notes.filter((t) => staffFor(clef, t) === 'treble')
    const lower = step.notes.filter((t) => staffFor(clef, t) === 'bass')
    return {
      treble: upper.length ? makeNote(upper, 'treble', key) : null,
      bass: lower.length ? makeNote(lower, 'bass', key) : null,
    }
  })
  const voices = grand
    ? [
        voiceOf(parts.map((p) => p.treble ?? new GhostNote('w'))),
        voiceOf(parts.map((p) => p.bass ?? new GhostNote('w'))),
      ]
    : [voiceOf(parts.map((p) => (clef === 'bass' ? p.bass : p.treble)!))]

  if (steps.length > 0) {
    const f = new Formatter()
    voices.forEach((v) => f.joinVoices([v]))
    const noteArea = top.getNoteEndX() - top.getNoteStartX()
    f.format(voices, Math.min(noteArea, (noteArea / perLine) * steps.length) - 20)
    voices.forEach((v, i) => v.draw(ctx, staves[i]!))
  }

  const svg = host.querySelector('svg')!
  svg.setAttribute('viewBox', `0 0 ${STAFF_WIDTH} ${height}`)
  svg.removeAttribute('width')
  svg.removeAttribute('height')
  svg.style.width = '100%'
  svg.style.height = 'auto'
  // eslint-disable-next-line local/no-comments
  // VexFlow sets the host's size in pixels. Clearing it lets the SVG follow the column width.
  host.style.width = ''
  host.style.height = ''

  const real = parts.map((p) => [p.treble, p.bass].filter((n): n is StaveNote => n !== null))
  const noteXs = real.map((ns) => ns[0]!.getAbsoluteX() + ns[0]!.getGlyphWidth() / 2)
  const noteYs = real.map((ns) => {
    const ys = ns.flatMap((n) => n.getYs())
    return [Math.min(...ys), Math.max(...ys)] as [number, number]
  })

  const label = (g: SVGGElement, x: number, y: number, step: number, t: Target) => {
    const el = document.createElementNS(SVG_NS, 'text')
    el.setAttribute('x', String(x))
    el.setAttribute('y', String(y))
    el.setAttribute('text-anchor', 'middle')
    const finger = fingers?.[step]?.[steps[step]!.notes.indexOf(t)]
    if (finger) {
      const f = document.createElementNS(SVG_NS, 'tspan')
      f.setAttribute('class', 'mp-finger')
      f.textContent = String(finger)
      el.appendChild(f)
    }
    if (names) el.append(`${finger ? ' ' : ''}${targetName(t)}`)
    g.appendChild(el)
  }
  const bottomLine = staves.at(-1)!.getYForLine(4)
  const labelEls = labels
    ? named.map(({ up, down }, i) => {
        const g = document.createElementNS(SVG_NS, 'g')
        g.setAttribute('class', 'mp-name')
        const x = noteXs[i]!
        const p = parts[i]!
        if (up.length) {
          const ys = (grand ? p.treble : real[i]![0])?.getYs() ?? []
          const baseline = Math.min(top.getYForLine(0) - 10, ...ys.map((y) => y - 12))
          up.toReversed().forEach((t, j) => label(g, x, baseline - (up.length - 1 - j) * LABEL_LINE, i, t))
        }
        if (down.length) {
          const ys = p.bass?.getYs() ?? []
          const baseline = Math.max(bottomLine + 20, ...ys.map((y) => y + 20))
          down.toReversed().forEach((t, j) => label(g, x, baseline + j * LABEL_LINE, i, t))
          height = Math.max(height, Math.ceil(baseline + (down.length - 1) * LABEL_LINE + 6))
        }
        svg.appendChild(g)
        return g
      })
    : []
  svg.setAttribute('viewBox', `0 0 ${STAFF_WIDTH} ${height}`)

  return {
    svg,
    noteEls: real.map((ns) => ns.map((n) => n.getSVGElement()).filter((el): el is SVGElement => !!el)),
    labelEls,
    noteXs,
    noteYs,
    top: top.getYForLine(0) - 22,
    bottom: staves.at(-1)!.getYForLine(4) + 22,
    height,
  }
}
