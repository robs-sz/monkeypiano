import { useSelector } from '@tanstack/react-store'
import { useEffect, useState } from 'react'
import { elapsedMs } from '../lib/test/engine'
import { testStore } from '../state/testStore'

/** Ticks a local clock only while the test runs, without touching the store. */
function useNow(active: boolean, ms = 200) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    if (!active) return
    setNow(performance.now()) // don't show a stale time until the first tick
    const id = setInterval(() => setNow(performance.now()), ms)
    return () => clearInterval(id)
  }, [active, ms])
  return now
}

export function LiveStats() {
  const status = useSelector(testStore, (s) => s.status)
  const mode = useSelector(testStore, (s) => s.config.mode)
  const duration = useSelector(testStore, (s) => s.config.duration)
  const count = useSelector(testStore, (s) => s.config.count)
  const index = useSelector(testStore, (s) => s.index)
  const correct = useSelector(testStore, (s) => s.correct)
  const lastOffset = useSelector(testStore, (s) => (mode === 'rhythm' ? s.events.findLast((e) => e.correct)?.offset : undefined))
  const errors = useSelector(testStore, (s) => s.errors)
  const startedAt = useSelector(testStore, (s) => s.startedAt)
  const now = useNow(status === 'running', mode === 'rhythm' ? 50 : 200)

  const bpm = useSelector(testStore, (s) => s.config.bpm)
  const elapsed = status === 'ready' ? 0 : elapsedMs(testStore.state, now)
  // Rhythm mode: beats left in the count-in, until beat 0.
  const countIn = mode === 'rhythm' && startedAt !== null && now < startedAt ? Math.ceil((startedAt - now) / (60000 / bpm)) : 0
  const progress =
    countIn > 0
      ? `count-in ${countIn}`
      : mode === 'time'
        ? String(Math.max(0, Math.ceil(duration - elapsed / 1000)))
        : `${index}/${count}`
  const npm = elapsed > 1000 ? Math.round(correct / (elapsed / 60000)) : 0
  const acc = correct + errors === 0 ? 100 : Math.round((correct / (correct + errors)) * 100)

  return (
    <div className={`live-stats ${status}`} data-testid="live-stats">
      <span className="progress" data-testid="progress">{progress}</span>
      {startedAt !== null && (
        <>
          {mode === 'rhythm' ? (
            lastOffset !== undefined &&
            index > 0 && (
              <span title="last note vs. the beat" data-testid="last-offset">
                {lastOffset > 0 ? '+' : ''}
                {lastOffset} ms
              </span>
            )
          ) : (
            <span title="correct notes per minute">{npm} npm</span>
          )}
          <span title="accuracy">{acc}%</span>
          {errors > 0 && (
            <span className="err">
              {errors} {errors === 1 ? 'error' : 'errors'}
            </span>
          )}
        </>
      )}
    </div>
  )
}
