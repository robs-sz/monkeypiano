/**
 * All app sounds, synthesized with the Web Audio API (no samples to download, no Tone.js):
 * piano-like tones, metronome clicks and short feedback sounds.
 *
 * Browsers only allow audio after a user gesture on the page. The context is created lazily
 * and resumed on the first key press or click (see `unlockAudio`). A MIDI note alone does
 * not count as a gesture.
 */
let ctx: AudioContext | null = null
let master: GainNode | null = null
let volume = 0.7

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof AudioContext === 'undefined') return null
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    master = ctx.createGain()
    master.gain.value = volume
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return { ctx, out: master! }
}

export function setVolume(v: number): void {
  volume = Math.min(1, Math.max(0, v))
  if (master) master.gain.value = volume
}

/** Call from user-gesture handlers so later sounds (incl. ones triggered by MIDI) can play. */
export function unlockAudio(): void {
  audio()
}

/** Converts a performance.now() timestamp to AudioContext time. */
function toCtxTime(c: AudioContext, perfMs: number): number {
  return c.currentTime + Math.max(0, perfMs - performance.now()) / 1000
}

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** A short, soft piano-ish tone: a few decaying partials through a closing low-pass. */
export function playTone(midis: number | number[], durationS = 1.2): void {
  const a = audio()
  if (!a) return
  const { ctx: c, out } = a
  const t = c.currentTime
  const notes = Array.isArray(midis) ? midis : [midis]
  for (const midi of notes) {
    const env = c.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(0.28 / Math.sqrt(notes.length), t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.001, t + durationS)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(Math.min(freq(midi) * 8, 12000), t)
    lp.frequency.exponentialRampToValueAtTime(Math.max(freq(midi) * 1.5, 200), t + durationS)
    lp.connect(env).connect(out)
    for (const [mult, level, type] of [
      [1, 1, 'triangle'],
      [2, 0.35, 'sine'],
      [3, 0.12, 'sine'],
    ] as const) {
      const osc = c.createOscillator()
      osc.type = type
      osc.frequency.value = freq(midi) * mult
      const g = c.createGain()
      g.gain.value = level
      osc.connect(g).connect(lp)
      osc.start(t)
      osc.stop(t + durationS + 0.05)
    }
  }
}

/** Metronome click at a given performance.now() time; accented clicks are higher. */
export function playClick(accent: boolean, atPerfMs = performance.now()): void {
  const a = audio()
  if (!a) return
  const { ctx: c, out } = a
  const t = toCtxTime(c, atPerfMs)
  const osc = c.createOscillator()
  osc.type = 'square'
  osc.frequency.value = accent ? 1760 : 1175
  const env = c.createGain()
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(accent ? 0.22 : 0.14, t + 0.001)
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.04)
  osc.connect(env).connect(out)
  osc.start(t)
  osc.stop(t + 0.05)
}

/** Feedback: a soft high tick for a correct step, a short low buzz for an error. */
export function playFeedback(kind: 'ok' | 'error'): void {
  const a = audio()
  if (!a) return
  const { ctx: c, out } = a
  const t = c.currentTime
  const osc = c.createOscillator()
  const env = c.createGain()
  if (kind === 'ok') {
    osc.type = 'sine'
    osc.frequency.setValueAtTime(2200, t)
    env.gain.setValueAtTime(0.08, t)
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.05)
  } else {
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(110, t)
    osc.frequency.linearRampToValueAtTime(80, t + 0.15)
    env.gain.setValueAtTime(0.12, t)
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
  }
  osc.connect(env).connect(out)
  osc.start(t)
  osc.stop(t + 0.2)
}

/**
 * Metronome locked to a beat grid: beat k sounds at `anchorMs + k * beatMs` (performance.now()
 * time), so it lines up with rhythm-mode scoring. Uses a short look-ahead scheduler, so clicks
 * are timed by the audio clock rather than by timers. Beats before `firstBeat` stay silent
 * (beat 0 is usually your own first note; a count-in starts at a negative beat). Accents fall on
 * every bar's first beat. Returns a stop function.
 */
export function startMetronome(anchorMs: number, beatMs: number, firstBeat = 1, beatsPerBar = 4): () => void {
  if (!audio()) return () => {}
  const LOOKAHEAD_MS = 120
  let next = Math.max(firstBeat, Math.ceil((performance.now() - anchorMs) / beatMs))
  const schedule = () => {
    const horizon = performance.now() + LOOKAHEAD_MS
    while (anchorMs + next * beatMs < horizon) {
      playClick(((next % beatsPerBar) + beatsPerBar) % beatsPerBar === 0, anchorMs + next * beatMs)
      next++
    }
  }
  schedule()
  const id = setInterval(schedule, 25)
  return () => clearInterval(id)
}
