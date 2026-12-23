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

export function unlockAudio(): void {
  audio()
}

function toCtxTime(c: AudioContext, perfMs: number): number {
  return c.currentTime + Math.max(0, perfMs - performance.now()) / 1000
}

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

const MAX_PARTIALS = 8
const ATTACK_S = 0.003
const STRIKE_S = 0.08
const AFTER_STRIKE = 0.35
const DAMPER_S = 0.08
const DETUNE = 1.0009

let noise: AudioBuffer | null = null
function noiseOf(c: BaseAudioContext): AudioBuffer {
  if (noise?.sampleRate === c.sampleRate) return noise
  noise = c.createBuffer(1, Math.round(c.sampleRate * 0.05), c.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

function pianoNote(c: BaseAudioContext, out: AudioNode, midi: number, t: number, holdS: number, level: number) {
  const f = freq(midi)
  const stretch = 0.0002 * 2 ** ((midi - 60) / 24)
  const ring = Math.min(4, Math.max(0.5, 2.5 * 2 ** (-(midi - 48) / 18)))
  const end = t + holdS + DAMPER_S * 6
  const partials = Math.max(1, Math.min(MAX_PARTIALS, Math.floor(10000 / f)))
  const amps = Array.from({ length: partials }, (_, i) => 1 / (i + 1) ** 1.3)
  const scale = level / amps.reduce((a, b) => a + b, 0)

  const voice = (hz: number, peak: number, decay: number) => {
    const osc = c.createOscillator()
    osc.frequency.value = hz
    const env = c.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(peak, t + ATTACK_S)
    env.gain.setTargetAtTime(peak * AFTER_STRIKE, t + ATTACK_S, STRIKE_S)
    env.gain.setTargetAtTime(0, t + STRIKE_S * 2, decay)
    env.gain.setTargetAtTime(0, t + holdS, DAMPER_S)
    osc.connect(env).connect(out)
    osc.start(t)
    osc.stop(end)
  }
  amps.forEach((amp, i) => {
    const n = i + 1
    const hz = n * f * Math.sqrt(1 + stretch * n * n)
    const decay = ring / n ** 0.7
    if (n === 1) {
      voice(hz, amp * scale * 0.7, decay)
      voice(hz * DETUNE, amp * scale * 0.3, decay)
    } else voice(hz, amp * scale, decay)
  })

  const hammer = c.createBufferSource()
  hammer.buffer = noiseOf(c)
  const band = c.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = Math.min(f * 4, 5000)
  const hit = c.createGain()
  hit.gain.setValueAtTime(level * 0.6, t)
  hit.gain.setTargetAtTime(0, t, 0.008)
  hammer.connect(band).connect(hit).connect(out)
  hammer.start(t)
}

export function playTone(midis: number | number[], durationS = 1.2): void {
  const a = audio()
  if (!a) return
  const notes = Array.isArray(midis) ? midis : [midis]
  for (const midi of notes) pianoNote(a.ctx, a.out, midi, a.ctx.currentTime, durationS, 0.4 / Math.sqrt(notes.length))
}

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
