import { KEYS } from '../lib/music/keys'
import { isBlackKey, midiToName, MIDI_MAX, MIDI_MIN, nameToMidi } from '../lib/music/notes'
import { BPM_MAX, BPM_MIN, CHORD_SIZES, CLEFS, RANGE_PRESETS, type Clef, type TestConfig } from '../lib/test/config'
import { Choice, ON_OFF } from './Choice'

export const clefOptions = (grandDisabled: boolean) =>
  CLEFS.map((c) =>
    c === 'grand' && grandDisabled
      ? { value: c, label: c, disabled: true, title: 'Needs a MIDI keyboard: two staves are too much for the computer keyboard.' }
      : { value: c, label: c },
  )

/** One-click ranges for the clef; the matching one is highlighted. */
export function RangePresets({
  clef,
  low,
  high,
  onChange,
}: {
  clef: Clef
  low: number
  high: number
  onChange: (range: { low: number; high: number }) => void
}) {
  const presets = RANGE_PRESETS[clef].map((p) => {
    const [lo, hi] = [nameToMidi(p.low)!, nameToMidi(p.high)!]
    return { label: p.label, low: lo, high: hi, title: `${p.label}: ${midiToName(lo)}–${midiToName(hi)}` }
  })
  return (
    <Choice
      name="range presets"
      testId="range-presets"
      options={presets.map((p) => ({ value: `${p.low}-${p.high}`, label: p.label, title: p.title }))}
      value={`${low}-${high}`}
      onChange={(v) => {
        const p = presets.find((x) => `${x.low}-${x.high}` === v)!
        onChange({ low: p.low, high: p.high })
      }}
    />
  )
}

const WHITE_KEYS = Array.from({ length: MIDI_MAX - MIDI_MIN + 1 }, (_, i) => MIDI_MIN + i).filter((m) => !isBlackKey(m))

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      {children}
    </div>
  )
}

/**
 * Everything about a test beyond its length, in two groups: what you read, and how it plays.
 * Opened from the title row (or Esc); every change applies at once and restarts the test.
 */
export function OptionsPanel({
  config,
  onChange,
  grandDisabled = false,
}: {
  config: TestConfig
  onChange: (p: Partial<TestConfig>) => void
  /** No MIDI keyboard: the grand staff can't be played on the computer keyboard. */
  grandDisabled?: boolean
}) {
  return (
    <section className="options" id="test-options" aria-label="test options" data-testid="options">
      <div className="options-group">
        <h2>What you read</h2>
        <Field label="clef">
          <Choice name="clef" options={clefOptions(grandDisabled)} value={config.clef} onChange={(clef) => onChange({ clef })} />
        </Field>
        <Field label="key">
          <select aria-label="key signature" value={config.key} onChange={(e) => onChange({ key: e.target.value as TestConfig['key'] })}>
            {KEYS.map((k) => (
              <option key={k} value={k}>
                {k} major
              </option>
            ))}
          </select>
        </Field>
        <Field label="range">
          <span className="range">
            <select aria-label="lowest note" value={config.low} onChange={(e) => onChange({ low: Number(e.target.value) })}>
              {WHITE_KEYS.map((m) => (
                <option key={m} value={m}>
                  {midiToName(m)}
                </option>
              ))}
            </select>
            <span className="muted">to</span>
            <select aria-label="highest note" value={config.high} onChange={(e) => onChange({ high: Number(e.target.value) })}>
              {WHITE_KEYS.map((m) => (
                <option key={m} value={m}>
                  {midiToName(m)}
                </option>
              ))}
            </select>
          </span>
        </Field>
        <Field label="presets">
          <RangePresets clef={config.clef} low={config.low} high={config.high} onChange={onChange} />
        </Field>
        <Field label="accidentals">
          <Choice name="accidentals" options={ON_OFF} value={config.accidentals} onChange={(accidentals) => onChange({ accidentals })} />
        </Field>
        <Field label="notes per step">
          <Choice
            name="notes per step"
            options={CHORD_SIZES.map((n) => ({ value: n, label: n === 1 ? 'single' : `${n}-note chords` }))}
            value={config.chordSize}
            onChange={(chordSize) => onChange({ chordSize })}
          />
        </Field>
      </div>
      <div className="options-group">
        <h2>How it plays</h2>
        <Field label="note names">
          <Choice
            name="note names"
            testId="names-toggle"
            options={[
              { value: 'off' as const, label: 'off' },
              { value: 'hesitate' as const, label: 'on pause' },
              { value: 'always' as const, label: 'always' },
            ]}
            value={config.names}
            onChange={(names) => onChange({ names })}
          />
        </Field>
        <Field label="octave">
          <Choice
            name="octave"
            options={[
              { value: 'exact' as const, label: 'exact' },
              { value: 'any' as const, label: 'any' },
            ]}
            value={config.octave}
            onChange={(octave) => onChange({ octave })}
          />
        </Field>
        {config.mode === 'rhythm' ? (
          <Field label="tempo">
            <span className="stepper">
              <button type="button" className="opt" aria-label="slower" onClick={() => onChange({ bpm: Math.max(BPM_MIN, config.bpm - 10) })}>
                −
              </button>
              <span className="bpm" data-testid="bpm">
                {config.bpm} bpm
              </span>
              <button type="button" className="opt" aria-label="faster" onClick={() => onChange({ bpm: Math.min(BPM_MAX, config.bpm + 10) })}>
                +
              </button>
            </span>
          </Field>
        ) : (
          <Field label="wrong note">
            <Choice
              name="wrong note"
              options={[
                { value: 'stop' as const, label: 'wait' },
                { value: 'advance' as const, label: 'skip' },
              ]}
              value={config.onError}
              onChange={(onError) => onChange({ onError })}
            />
          </Field>
        )}
        <Field label="learn mode">
          <Choice name="learn mode" options={ON_OFF} value={config.learn} onChange={(learn) => onChange({ learn })} />
        </Field>
        <Field label="smart practice">
          <Choice name="smart practice" options={ON_OFF} value={config.smart} onChange={(smart) => onChange({ smart })} />
        </Field>
      </div>
    </section>
  )
}
