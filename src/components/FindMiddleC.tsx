import { useEffect, useState } from 'react'
import { onNote } from '../input/bus'
import { midiToName, pitchClass } from '../lib/music/notes'

type Step = { kind: 'idle' } | { kind: 'listening'; message?: string } | { kind: 'naming'; raw: number }

/**
 * Middle C calibration: press the middle C of your keyboard, then say what your keyboard calls
 * it. Lines the keys up if the keyboard sends another octave (octave shift, transpose), and sets
 * the note naming (C3 or C4) to match its labels.
 */
export function FindMiddleC({
  keyShift,
  onSave,
}: {
  keyShift: number
  onSave: (p: { keyShift: number; middleC?: 3 | 4 }) => void
}) {
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    if (step.kind !== 'listening') return
    return onNote((midi, source) => {
      if (source !== 'midi') return
      const raw = midi - keyShift
      if (pitchClass(raw) !== 0)
        setStep({ kind: 'listening', message: `That was note ${raw}, not a C. Press the C nearest the middle.` })
      else setStep({ kind: 'naming', raw })
    })
  }, [step.kind, keyShift])

  const save = (raw: number, middleC?: 3 | 4) => {
    const shift = 60 - raw
    onSave(middleC ? { keyShift: shift, middleC } : { keyShift: shift })
    setStep({ kind: 'idle' })
    setDone(
      shift === 0
        ? 'Your keyboard sends middle C as it should (note 60). Saved.'
        : `Your keyboard sends middle C as note ${raw}; keys are now moved ${shift > 0 ? 'up' : 'down'} ${Math.abs(shift / 12)} ${Math.abs(shift) === 12 ? 'octave' : 'octaves'}.`,
    )
  }

  return (
    <div className="calibrate" data-testid="find-middle-c">
      <div className="calibrate-row">
        {keyShift !== 0 && (
          <span className="num" data-testid="key-shift">
            {keyShift > 0 ? '+' : ''}
            {keyShift / 12} oct
          </span>
        )}
        {step.kind === 'idle' && (
          <button type="button" className="button" onClick={(e) => (e.currentTarget.blur(), setDone(null), setStep({ kind: 'listening' }))}>
            find middle C
          </button>
        )}
        {step.kind !== 'idle' && (
          <button type="button" className="button" onClick={() => setStep({ kind: 'idle' })}>
            cancel
          </button>
        )}
        {step.kind === 'idle' && keyShift !== 0 && (
          <button type="button" className="button" onClick={() => (onSave({ keyShift: 0 }), setDone(null))}>
            reset
          </button>
        )}
      </div>
      {step.kind === 'listening' && (
        <small className="muted" role="status">
          {step.message ?? 'Press middle C on your keyboard: the C nearest the middle, usually just left of the brand name.'}
        </small>
      )}
      {step.kind === 'naming' && (
        <>
          <small className="muted" role="status">
            Got it. What does your keyboard or its manual call this key?
          </small>
          <div className="calibrate-row">
            <button type="button" className="button" onClick={() => save(step.raw, 3)}>
              C3
            </button>
            <button type="button" className="button" onClick={() => save(step.raw, 4)}>
              C4
            </button>
            <button type="button" className="button" onClick={() => save(step.raw)}>
              not sure
            </button>
          </div>
        </>
      )}
      {done && <small className="muted">{done} Note names: middle C is {midiToName(60)}.</small>}
    </div>
  )
}
