import { useEffect, useRef } from 'react'
import { onNote } from '../input/bus'
import type { SoundPrefs } from '../lib/persist/storage'
import { COUNT_IN_BEATS, type TestConfig } from '../lib/test/config'
import { beatMs } from '../lib/test/engine'
import { testStore } from '../state/testStore'
import { playFeedback, playTone, setVolume, startMetronome, unlockAudio } from './audio'

/** Wires the test to sound: played-note tones, feedback, metronome and the Space hint. */
export function useTestSounds(sound: SoundPrefs, config: TestConfig): void {
  const prefs = useRef(sound)
  prefs.current = sound

  useEffect(() => setVolume(sound.volume), [sound.volume])

  // Audio may only start after a user gesture.
  useEffect(() => {
    window.addEventListener('keydown', unlockAudio, true)
    window.addEventListener('pointerdown', unlockAudio, true)
    return () => {
      window.removeEventListener('keydown', unlockAudio, true)
      window.removeEventListener('pointerdown', unlockAudio, true)
    }
  }, [])

  useEffect(
    () =>
      onNote((midi, source) => {
        const p = prefs.current
        if (source === 'midi' ? p.midiTones : p.tones) playTone(midi)
      }),
    [],
  )

  // Feedback sounds, from store changes (outside React renders).
  useEffect(() => {
    let { correct, errors } = testStore.state
    const sub = testStore.subscribe((s) => {
      if (prefs.current.feedback) {
        if (s.errors > errors) playFeedback('error')
        else if (s.correct > correct) playFeedback('ok')
      }
      correct = s.correct
      errors = s.errors
    })
    return () => sub.unsubscribe()
  }, [])

  // Metronome: beat 0 is the first note (rhythm mode: right after the count-in, which clicks
  // too); clicks run until the test ends or restarts.
  const wantMetronome = config.mode === 'rhythm' || sound.metronome
  const beat = beatMs(config)
  const firstBeat = config.mode === 'rhythm' ? -COUNT_IN_BEATS : 1
  useEffect(() => {
    if (!wantMetronome) return
    let stop: (() => void) | null = null
    let anchor: number | null = null
    const sync = () => {
      const s = testStore.state
      const run = s.status === 'running' ? s.startedAt : null
      if (run === anchor) return
      stop?.()
      stop = run === null ? null : startMetronome(run, beat, firstBeat)
      anchor = run
    }
    sync()
    const sub = testStore.subscribe(sync)
    return () => {
      sub.unsubscribe()
      stop?.()
    }
  }, [wantMetronome, beat, firstBeat])

  // Space: hear the current target (doesn't count as playing it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || !prefs.current.hint) return
      if (e.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) return
      e.preventDefault()
      const s = testStore.state
      const step = s.steps[s.index]
      if (step && s.status !== 'finished') playTone(step.notes.map((n) => n.midi))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
