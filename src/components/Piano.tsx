import { useSelector } from '@tanstack/react-store'
import { useEffect } from 'react'
import { emitNote, onNote } from '../input/bus'
import { KEY_LETTERS, keyboardStore } from '../input/keyboard'
import { isBlackKey, midiToName, pitchClass } from '../lib/music/notes'
import { useKeyboardLayout } from './keyboardLayout'

const KEY_WIDTH = 40

/**
 * On-screen piano at a natural key size. The test's range [low, high] is playable; the keys
 * around it are shown greyed out and disabled, for context. Any input (MIDI, computer
 * keyboard, clicks) lights up its key, disabled ones included.
 */
export function Piano({
  low,
  high,
  possible,
  names = false,
}: {
  low: number
  high: number
  possible: (midi: number) => boolean
  /** Name every key in the range (C4, F#4…), not only the Cs. */
  names?: boolean
}) {
  const { ref, keys, whites, keyW, blackW, blackLeft } = useKeyboardLayout(low, high, KEY_WIDTH)
  const kbOctave = useSelector(keyboardStore, (s) => s.octave)
  // Computer-keyboard letters, each under the key it plays at the current octave (z / x move them).
  const kbC = (kbOctave + 1) * 12
  const centre = (m: number) =>
    isBlackKey(m) ? blackLeft(m) + blackW / 2 : whites.indexOf(m) * keyW + keyW / 2
  // Only for notes this test can ask for, so the caps show exactly what you need.
  const letters = KEY_LETTERS.map((k) => ({ ...k, midi: kbC + k.offset })).filter(
    (k) => keys.includes(k.midi) && possible(k.midi),
  )
  const playable = (m: number) => m >= low && m <= high

  useEffect(
    () =>
      onNote((midi) => {
        const el = ref.current?.querySelector<HTMLElement>(`[data-midi="${midi}"]`)
        if (!el) return
        el.classList.remove('lit')
        void el.offsetWidth
        el.classList.add('lit')
      }),
    [ref],
  )

  const press = (m: number) => (e: React.PointerEvent) => {
    e.preventDefault()
    emitNote(m, 'screen')
  }

  return (
    <div className="piano-wrap" ref={ref}>
      <div className="piano" data-testid="piano" style={{ width: whites.length * keyW }}>
        {whites.map((m) => (
          <button
            key={m}
            type="button"
            tabIndex={-1}
            className={playable(m) ? 'key white' : 'key white off'}
            disabled={!playable(m)}
            data-midi={m}
            aria-label={midiToName(m)}
            style={{ width: keyW }}
            onPointerDown={playable(m) ? press(m) : undefined}
          >
            {(pitchClass(m) === 0 || (names && playable(m))) && <span className="label">{midiToName(m)}</span>}
          </button>
        ))}
        {keys.filter(isBlackKey).map((m) => (
          <button
            key={m}
            type="button"
            tabIndex={-1}
            className={playable(m) ? 'key black' : 'key black off'}
            disabled={!playable(m)}
            data-midi={m}
            aria-label={midiToName(m)}
            style={{ left: blackLeft(m), width: blackW }}
            onPointerDown={playable(m) ? press(m) : undefined}
          >
            {names && playable(m) && <span className="label">{midiToName(m)}</span>}
          </button>
        ))}
      </div>
      <div
        className={letters.some((k) => isBlackKey(k.midi)) ? 'kb-letters two-rows' : 'kb-letters'}
        style={{ width: whites.length * keyW }}
        aria-hidden
        data-testid="kb-letters"
      >
        {letters.map((k) => (
          <kbd key={k.letter} className={isBlackKey(k.midi) ? 'cap on-black' : 'cap'} style={{ left: centre(k.midi) }}>
            {k.letter}
          </kbd>
        ))}
      </div>
    </div>
  )
}
