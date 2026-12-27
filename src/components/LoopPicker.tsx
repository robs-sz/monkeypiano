import { midiToName } from '../lib/music/notes'
import { loopAfterClick, type Loop, type SongStep } from '../lib/songs/song'

export function LoopPicker({
  steps,
  loop,
  names,
  onChange,
}: {
  steps: SongStep[]
  loop: Loop | null
  names: boolean
  onChange: (loop: string | undefined) => void
}) {
  return (
    <div className="loop-picker" role="group" aria-label="repeat chords" data-testid="loop-picker">
      <span className="control-label">repeat</span>
      <div className="loop-steps">
        {steps.map((s, i) => {
          const n = i + 1
          const on = !!loop && n >= loop.first && n <= loop.last
          return (
            <button
              key={n}
              type="button"
              className={on ? 'loop-step active' : 'loop-step'}
              aria-pressed={on}
              aria-label={`chord ${n}`}
              title={loop ? undefined : 'Repeat this chord'}
              onClick={(e) => {
                const next = loopAfterClick(loop, n)
                onChange(next ? `${next.first}-${next.last}` : undefined)
                e.currentTarget.blur()
              }}
            >
              {names
                ? [...s.notes].sort((a, b) => b.midi - a.midi).map((x) => <span key={x.midi}>{midiToName(x.midi).replace('#', '♯')}</span>)
                : n}
            </button>
          )
        })}
      </div>
      <button
        type="button"
        className="loop-clear"
        disabled={!loop}
        onClick={(e) => {
          onChange(undefined)
          e.currentTarget.blur()
        }}
      >
        whole section
      </button>
    </div>
  )
}
