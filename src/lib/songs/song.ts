import { Midi as MidiFile } from '@tonejs/midi'
import { midiToName, nameToMidi, type Midi } from '../music/notes'

export type Hand = 'right' | 'left'
export const HAND_CHOICES = ['right', 'left', 'both'] as const
export type HandChoice = (typeof HAND_CHOICES)[number]

export interface SongNote {
  midi: Midi
  time: number
  duration: number
  hand: Hand
}

export interface Song {
  id: string
  title: string
  by: string
  builtin: boolean
  notes: SongNote[]
  bars?: number[]
}

export const STEP_TOLERANCE_S = 0.03

export interface SongStep {
  time: number
  notes: SongNote[]
}

export const handPlays = (choice: HandChoice, hand: Hand) => choice === 'both' || choice === hand

export function stepsOf(notes: SongNote[], choice: HandChoice): SongStep[] {
  const steps: SongStep[] = []
  for (const n of [...notes].filter((n) => handPlays(choice, n.hand)).sort((a, b) => a.time - b.time || a.midi - b.midi)) {
    const last = steps.at(-1)
    if (last && n.time - last.time <= STEP_TOLERANCE_S) {
      if (!last.notes.some((x) => x.midi === n.midi)) last.notes.push(n)
    } else steps.push({ time: n.time, notes: [n] })
  }
  return steps
}

const REACH = 12

export function chordsToFreeLeftHand(notes: SongNote[]): SongNote[] {
  const right = notes.filter((n) => n.hand === 'right')
  const chords = stepsOf(notes, 'both')
    .filter((s) => s.notes.length >= 3 && s.notes.every((n) => n.hand === 'right'))
    .map((s) => ({ time: s.time, low: s.notes.map((n) => n.midi).sort((a, b) => a - b).slice(0, 3) }))
    .filter(({ low }) => low[2]! - low[0]! <= REACH)
  const unreachable = chords.filter(({ time, low }) =>
    right.some((n) => n.midi - low[0]! > REACH && n.time <= time + STEP_TOLERANCE_S && n.time + n.duration > time + STEP_TOLERANCE_S),
  )
  const shapes = new Set(unreachable.map((c) => c.low.join()))
  const moved = chords.filter((c) => shapes.has(c.low.join()))
  return notes.map((n) =>
    n.hand === 'right' && moved.some((c) => n.time >= c.time && n.time - c.time <= STEP_TOLERANCE_S && c.low.includes(n.midi))
      ? { ...n, hand: 'left' }
      : n,
  )
}

export function barStarts(song: Pick<Song, 'notes' | 'bars'>): number[] {
  return song.bars?.length ? song.bars : stepsOf(song.notes, 'both').filter((_, i) => i % 4 === 0).map((s) => s.time)
}

export function songFrom<T extends Pick<Song, 'notes' | 'bars'>>(song: T, start: number): T {
  if (start <= 0) return song
  const keep = (t: number) => t >= start - STEP_TOLERANCE_S
  return {
    ...song,
    notes: song.notes.filter((n) => keep(n.time)).map((n) => ({ ...n, time: round(n.time - start) })),
    bars: barStarts(song)
      .filter(keep)
      .map((t) => round(t - start)),
  }
}

export function startChoices(song: Pick<Song, 'notes' | 'bars'>, hands: HandChoice, current = 0) {
  const starts = barStarts(song)
  const steps = stepsOf(song.notes, hands)
  return starts
    .map((time, i) => {
      const next = starts[i + 1] ?? Infinity
      const inBar = steps.filter((s) => s.time >= time - STEP_TOLERANCE_S && s.time < next - STEP_TOLERANCE_S)
      const names = inBar.map((s) => [...new Set(s.notes.map((n) => n.midi))].sort((a, b) => a - b).map((m) => midiToName(m)))
      const preview = names.slice(0, 4).map((n) => n.join('+'))
      return { time, bar: i + 1, preview: preview.join(' '), steps: names }
    })
    .filter((c) => c.preview || c.bar === 1 || Math.abs(c.time - current) < 0.001)
}

export function stepsText(steps: SongStep[], perLine = 8): string {
  const words = steps.map((s) =>
    [...new Set(s.notes.map((n) => n.midi))]
      .sort((a, b) => a - b)
      .map((m) => midiToName(m))
      .join('+'),
  )
  const lines: string[] = []
  for (let i = 0; i < words.length; i += perLine) lines.push(words.slice(i, i + perLine).join(' '))
  return lines.join('\n')
}

function mergePickup(bars: number[]): number[] {
  return bars.length > 2 && bars[1]! - bars[0]! < bars[2]! - bars[1]! - 0.001 ? [bars[0]!, ...bars.slice(2)] : bars
}

export function barsOfVoice(text: string, bpm: number): number[] {
  const beat = 60 / bpm
  const bars = [0]
  let t = 0
  for (const token of text.split(/\s+/).filter(Boolean)) {
    if (token === '|') bars.push(round(t))
    else t += Number(token.split(':')[1] ?? '1') * beat
  }
  if (bars.at(-1)! >= round(t)) bars.pop()
  return mergePickup(bars)
}

export interface Section {
  from: number
  to: number
  start: number
  end: number
  firstBar: number
  lastBar: number
}

export function sectionsOf(steps: SongStep[], bars: number[] | undefined, size: number): Section[] {
  if (steps.length === 0) return []
  const starts = bars?.length ? bars : steps.filter((_, i) => i % 4 === 0).map((s) => s.time)
  const barOf = (t: number) => Math.max(0, starts.findLastIndex((b) => b <= t + STEP_TOLERANCE_S))
  const out: Section[] = []
  steps.forEach((step, i) => {
    const n = Math.floor(barOf(step.time) / size)
    const last = out.at(-1)
    if (last && last.firstBar === n * size + 1) last.to = i + 1
    else {
      const lastBar = Math.min(n * size + size, starts.length)
      out.push({ from: i, to: i + 1, start: i === 0 ? Math.min(starts[n * size]!, step.time) : starts[n * size]!, end: Infinity, firstBar: n * size + 1, lastBar })
    }
  })
  out.forEach((sec, i) => (sec.end = out[i + 1]?.start ?? Infinity))
  return out
}

export const sectionNumbers = (value: number | string): number[] => String(value).split('_').map(Number).filter((n) => n > 0)

export function toggleSection(value: number | string, n: number): number | string {
  const on = sectionNumbers(value)
  const next = on.includes(n) ? on.filter((x) => x !== n) : [...on, n].sort((a, b) => a - b)
  return next.length > 1 ? next.join('_') : (next[0] ?? 0)
}

export function joinSections(notes: SongNote[], steps: SongStep[], picked: Section[]) {
  const copies = new Map<SongNote, SongNote>()
  const joined: SongStep[] = []
  const indices: number[] = []
  let at = picked[0]?.start ?? 0
  for (const sec of picked) {
    const shift = sec.start - at
    const move = (n: SongNote) => (shift ? { ...n, time: round(n.time - shift) } : n)
    for (const n of notes) {
      if (n.time >= sec.start - STEP_TOLERANCE_S && n.time < sec.end - STEP_TOLERANCE_S) copies.set(n, move(n))
    }
    for (let i = sec.from; i < sec.to; i++) {
      const step = steps[i]!
      indices.push(i)
      joined.push({ time: round(step.time - shift), notes: step.notes.map((n) => copies.get(n) ?? move(n)) })
    }
    at += sec.end - sec.start
  }
  return { notes: [...copies.values()], steps: joined, indices, copies }
}

export function parseVoice(text: string, hand: Hand, bpm: number): SongNote[] {
  const beat = 60 / bpm
  const out: SongNote[] = []
  let t = 0
  for (const token of text.split(/\s+/).filter((x) => x && x !== '|')) {
    const [pitches, beats = '1'] = token.split(':')
    const duration = Number(beats) * beat
    if (pitches !== 'r') {
      for (const p of pitches!.split('+')) {
        const midi = nameToMidi(p)
        if (midi === null) throw new Error(`Bad note "${p}" in "${token}"`)
        out.push({ midi, time: round(t), duration: round(duration * 0.95), hand })
      }
    }
    t += duration
  }
  return out
}

const round = (x: number) => Math.round(x * 1000) / 1000

export function songFromMidi(data: ArrayBuffer, fileName: string): Song {
  const file = new MidiFile(data)
  const tracks = file.tracks.filter((t) => t.notes.length > 0 && !t.instrument.percussion && t.channel !== 9)
  if (tracks.length === 0) throw new Error('This file has no notes to play.')
  const avg = (t: (typeof tracks)[number]) => t.notes.reduce((a, n) => a + n.midi, 0) / t.notes.length
  const byPitch = tracks.length === 2 ? [...tracks].sort((a, b) => avg(b) - avg(a)) : null
  const notes: SongNote[] = tracks.flatMap((t) =>
    t.notes.map((n) => ({
      midi: n.midi,
      time: round(n.time),
      duration: round(n.duration),
      hand: byPitch ? (t === byPitch[0] ? 'right' : 'left') : n.midi >= 60 ? 'right' : 'left',
    })),
  )
  notes.sort((a, b) => a.time - b.time || a.midi - b.midi)
  const start = notes[0]!.time
  for (const n of notes) n.time = round(n.time - start)
  const end = Math.max(...notes.map((n) => n.time + n.duration))
  const bars = midiBars(file)
    .map((t) => round(t - start))
    .filter((t, i, all) => t < end && (all[i + 1] ?? Infinity) > 0)
  const title = file.name.trim() || fileName.replace(/\.midi?$/i, '')
  return { id: `import-${Date.now().toString(36)}`, title, by: `imported from ${fileName}`, builtin: false, notes, bars }
}

function midiBars(file: MidiFile): number[] {
  const { ppq, timeSignatures } = file.header
  const sigs = [...timeSignatures].sort((a, b) => a.ticks - b.ticks)
  const endTicks = Math.max(...file.tracks.flatMap((t) => t.notes.map((n) => n.ticks + n.durationTicks)))
  const bars: number[] = []
  let sig = 0
  for (let tick = 0; tick < endTicks && bars.length < 10000; ) {
    while (sigs[sig + 1] && sigs[sig + 1]!.ticks <= tick) sig++
    const [num, den] = sigs[sig]?.timeSignature ?? [4, 4]
    bars.push(file.header.ticksToSeconds(tick))
    tick += Math.max(1, Math.round((ppq * 4 * num!) / den!))
  }
  return bars
}
