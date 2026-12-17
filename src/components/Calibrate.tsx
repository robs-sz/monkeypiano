import { useEffect, useRef, useState } from 'react'
import { startMetronome, unlockAudio } from '../audio/audio'
import { onNote } from '../input/bus'
import { latencyFromTaps } from '../lib/test/calibrate'

const BEAT_MS = 600 // 100 bpm
const COUNT_IN = 4
const TAPS = 8

/**
 * Timing calibration: four clicks to get ready, then eight to tap along to, on any key, MIDI
 * key or the space bar. Saves the median delay from click to tap.
 */
export function Calibrate({ latencyMs, onSave }: { latencyMs: number; onSave: (ms: number) => void }) {
  const [taps, setTaps] = useState<number | null>(null) // null: not running
  const [message, setMessage] = useState<string | null>(null)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const start = () => {
    unlockAudio()
    setMessage(null)
    setTaps(0)
    // Beat 0 is one beat from now; beats 0–3 count in, 4–11 are the ones to tap.
    const anchor = performance.now() + BEAT_MS
    const clicks = Array.from({ length: TAPS }, (_, i) => anchor + (COUNT_IN + i) * BEAT_MS)
    const times: number[] = []
    const tap = (t: number) => {
      if (t < anchor + (COUNT_IN - 0.5) * BEAT_MS) return
      times.push(t)
      setTaps(times.length)
    }
    const stopClicks = startMetronome(anchor, BEAT_MS, 0)
    const offNote = onNote((_midi, _src, t) => tap(t))
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab' || e.key === 'Escape') return
      e.preventDefault()
      tap(e.timeStamp || performance.now())
    }
    window.addEventListener('keydown', onKey)
    const finish = () => {
      stop.current?.()
      const ms = latencyFromTaps(times, clicks, BEAT_MS)
      if (ms === null) setMessage('Too few taps near the clicks. Try again.')
      else {
        onSave(ms)
        setMessage(`Saved. You tap ${Math.abs(ms)} ms ${ms >= 0 ? 'after' : 'before'} the click.`)
      }
    }
    const timer = setTimeout(finish, (COUNT_IN + TAPS) * BEAT_MS + BEAT_MS)
    stop.current = () => {
      stopClicks()
      offNote()
      window.removeEventListener('keydown', onKey)
      clearTimeout(timer)
      setTaps(null)
      stop.current = null
    }
  }

  return (
    <div className="calibrate" data-testid="calibrate">
      <div className="calibrate-row">
        <span className="num" data-testid="latency">
          {latencyMs > 0 ? '+' : ''}
          {latencyMs} ms
        </span>
        <button type="button" className="button" disabled={taps !== null} onClick={(e) => (e.currentTarget.blur(), start())}>
          {taps === null ? 'calibrate' : `tap along… ${taps}/${TAPS}`}
        </button>
        {latencyMs !== 0 && taps === null && (
          <button type="button" className="button" onClick={() => (onSave(0), setMessage(null))}>
            reset
          </button>
        )}
      </div>
      {taps !== null && <small className="muted">Four clicks to get ready, then tap on each of the next eight.</small>}
      {message && <small className="muted">{message}</small>}
    </div>
  )
}
