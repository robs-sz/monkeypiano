import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { isBlackKey, midiToName, MIDI_MAX, MIDI_MIN } from '../lib/music/notes'
import { prefsQuery, THEMES, useSavePrefs, type Prefs } from '../lib/persist/storage'
import { KEYS } from '../lib/music/keys'
import { BPM_MAX, BPM_MIN, CHORD_SIZES, COUNTS, DURATIONS, MODES, type Clef } from '../lib/test/config'
import { playTone, setVolume } from '../audio/audio'
import { useSelector } from '@tanstack/react-store'
import { midiStore } from '../input/midi'
import { Choice, ON_OFF } from '../components/Choice'
import { clefOptions, RangePresets } from '../components/OptionsPanel'
import { Calibrate } from '../components/Calibrate'
import { FindMiddleC } from '../components/FindMiddleC'
import { notePool } from '../lib/music/generate'
import { learnNotes } from '../lib/test/learn'

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
})

const WHITE_KEYS = Array.from({ length: MIDI_MAX - MIDI_MIN + 1 }, (_, i) => MIDI_MIN + i).filter((m) => !isBlackKey(m))

function Row({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <section className="setting">
      <div>
        <h3>{label}</h3>
        {help && <p className="muted">{help}</p>}
      </div>
      <div className="setting-control">{children}</div>
    </section>
  )
}

function SettingsPage() {
  const { data: prefs } = useSuspenseQuery(prefsQuery)
  const save = useSavePrefs()
  const cfg = prefs.config
  const setConfig = (patch: Partial<Prefs['config']>) => save.mutate({ config: { ...cfg, ...patch } })
  const range = prefs.ranges[cfg.clef]
  const snd = prefs.sound
  const setSound = (patch: Partial<Prefs['sound']>) => save.mutate({ sound: { ...snd, ...patch } })
  const setRange = (clef: Clef, patch: Partial<{ low: number; high: number }>) => {
    const next = { ...prefs.ranges[clef], ...patch }
    if (next.low > next.high) [next.low, next.high] = [next.high, next.low]
    save.mutate({ ranges: { ...prefs.ranges, [clef]: next } })
  }
  const inputs = useSelector(midiStore, (s) => s.inputs)
  const midiMissing = useSelector(midiStore, (s) => s.status !== 'pending' && s.inputs.length === 0)
  const lastNoteAt = useSelector(midiStore, (s) => s.lastNoteAt)
  const recent = useSelector(midiStore, (s) => s.recent)
  const pool = notePool({ ...cfg, ...range })
  const poolCount = pool.length
  const learnCount = learnNotes(pool, prefs.learned[cfg.clef], cfg.clef).length

  return (
    <div className="settings" data-testid="settings">
      <header className="page-head">
        <h1>Settings</h1>
        <p className="muted">
          Your defaults for new tests. The options on the <Link to="/">test screen</Link> change them too, and a shared
          link can override them for one test.
        </p>
      </header>
      <h2 className="settings-section">Appearance</h2>
      <Row label="theme">
        <Choice name="theme" options={THEMES.map((t) => ({ value: t.id, label: t.label }))} value={prefs.theme} onChange={(theme) => save.mutate({ theme })} />
      </Row>
      <Row
        label="note naming"
        help="What middle C is called. Standard naming says C4; Yamaha and some keyboard manuals call the same key C3. Only the names change, never the keys. Not sure? Use find middle C under Devices."
      >
        <Choice
          name="note naming"
          options={[
            { value: 4 as const, label: 'middle C = C4' },
            { value: 3 as const, label: 'middle C = C3' },
          ]}
          value={prefs.middleC}
          onChange={(middleC) => save.mutate({ middleC })}
        />
      </Row>
      <h2 className="settings-section">What you read</h2>
      <Row label="clef" help="Grand staff puts middle C and above on the treble staff. It needs a MIDI keyboard.">
        <Choice name="clef" options={clefOptions(midiMissing)} value={cfg.clef} onChange={(clef) => setConfig({ clef })} />
      </Row>
      <Row label="note range" help={`Saved per clef. Currently editing: ${cfg.clef}.`}>
        <div className="range">
          <select aria-label="lowest note" value={range.low} onChange={(e) => setRange(cfg.clef, { low: Number(e.target.value) })}>
            {WHITE_KEYS.map((m) => (
              <option key={m} value={m}>
                {midiToName(m)}
              </option>
            ))}
          </select>
          <span>to</span>
          <select aria-label="highest note" value={range.high} onChange={(e) => setRange(cfg.clef, { high: Number(e.target.value) })}>
            {WHITE_KEYS.map((m) => (
              <option key={m} value={m}>
                {midiToName(m)}
              </option>
            ))}
          </select>
        </div>
        <RangePresets clef={cfg.clef} low={range.low} high={range.high} onChange={(r) => setRange(cfg.clef, r)} />
      </Row>
      <Row label="accidentals" help="Include black keys, spelled as sharps or flats.">
        <Choice name="accidentals" options={[{ value: false, label: 'off' }, { value: true, label: 'on' }]} value={cfg.accidentals} onChange={(accidentals) => setConfig({ accidentals })} />
      </Row>
      <Row label="key signature" help="Notes come from the key's scale (plus all others with accidentals on). Every note shows its own accidental; nothing carries over.">
        <select aria-label="key signature" value={cfg.key} onChange={(e) => setConfig({ key: e.target.value as Prefs['config']['key'] })}>
          {KEYS.map((k) => (
            <option key={k} value={k}>
              {k} major
            </option>
          ))}
        </select>
      </Row>
      <Row label="notes per step" help="Chords: strike all notes within 300 ms. On the grand staff, chords are split between the hands.">
        <Choice name="chord size" options={CHORD_SIZES.map((n) => ({ value: n, label: n === 1 ? 'single' : `${n}-note chords` }))} value={cfg.chordSize} onChange={(chordSize) => setConfig({ chordSize })} />
      </Row>
      <h2 className="settings-section">How it plays</h2>
      <Row label="octave" help="Exact: the right key. Any: the right note name in any octave.">
        <Choice name="octave" options={[{ value: 'exact' as const, label: 'exact' }, { value: 'any' as const, label: 'any octave' }]} value={cfg.octave} onChange={(octave) => setConfig({ octave })} />
      </Row>
      <Row label="on error" help="Stop: the caret waits for the right note. Skip: the note is marked missed and the caret moves on. Rhythm mode always moves with the beat.">
        <Choice name="on error" options={[{ value: 'stop' as const, label: 'stop' }, { value: 'advance' as const, label: 'skip' }]} value={cfg.onError} onChange={(onError) => setConfig({ onError })} />
      </Row>
      <Row label="note names" help="A helper label above each note or chord. On pause: the current note's name appears after 2 s (half a beat in rhythm mode) or after a wrong note. Tests with names always on get their own personal bests.">
        <Choice
          name="note names"
          options={[
            { value: 'off' as const, label: 'off' },
            { value: 'hesitate' as const, label: 'on pause' },
            { value: 'always' as const, label: 'always' },
          ]}
          value={cfg.names}
          onChange={(names) => setConfig({ names })}
        />
      </Row>
      <Row
        label="learn mode"
        help={`Start with a few landmark notes (middle C, treble G, bass F) and add one note after each test where you read every note at least 3 times, 90% right. Now learning ${learnCount} of ${poolCount} ${cfg.clef} notes in this range.`}
      >
        <div className="calibrate-row">
          <Choice name="learn mode" options={ON_OFF} value={cfg.learn} onChange={(learn) => setConfig({ learn })} />
          {prefs.learned[cfg.clef].length > 0 && (
            <button type="button" className="button" onClick={() => save.mutate({ learned: { ...prefs.learned, [cfg.clef]: [] } })}>
              start over
            </button>
          )}
        </div>
      </Row>
      <Row label="smart practice" help="Pick your weak notes (from the last 30 tests) up to 5× more often.">
        <Choice name="smart practice" options={[{ value: false, label: 'off' }, { value: true, label: 'on' }]} value={cfg.smart} onChange={(smart) => setConfig({ smart })} />
      </Row>
      <h2 className="settings-section">Test length</h2>
      <Row label="mode">
        <Choice name="mode" options={MODES.map((m) => ({ value: m, label: m === 'count' ? 'notes' : m }))} value={cfg.mode} onChange={(mode) => setConfig({ mode })} />
      </Row>
      <Row label="time">
        <Choice name="duration" options={DURATIONS.map((d) => ({ value: d, label: `${d}s` }))} value={cfg.duration} onChange={(duration) => setConfig({ duration })} />
      </Row>
      <Row label="notes">
        <Choice name="count" options={COUNTS.map((c) => ({ value: c, label: String(c) }))} value={cfg.count} onChange={(count) => setConfig({ count })} />
      </Row>
      <Row label="tempo" help="Rhythm mode plays one step per beat; the metronome uses this tempo too.">
        <div className="range">
          <input
            type="range"
            aria-label="tempo"
            min={BPM_MIN}
            max={BPM_MAX}
            step={5}
            value={cfg.bpm}
            onChange={(e) => setConfig({ bpm: Number(e.target.value) })}
          />
          <span className="num">{cfg.bpm} bpm</span>
        </div>
      </Row>
      <Row
        label="timing offset"
        help="Rhythm mode counts every note this much earlier, to make up for delay in your speakers, keyboard and reactions. Calibrate: tap along to the clicks."
      >
        <Calibrate latencyMs={prefs.latencyMs} onSave={(latencyMs) => save.mutate({ latencyMs })} />
      </Row>
      <h2 className="settings-section">Sound</h2>
      <Row label="volume">
        <div className="range">
          <input
            type="range"
            aria-label="volume"
            min={0}
            max={1}
            step={0.05}
            value={snd.volume}
            onChange={(e) => {
              setVolume(Number(e.target.value))
              setSound({ volume: Number(e.target.value) })
            }}
            onPointerUp={() => playTone(69, 0.4)}
          />
          <span className="num">{Math.round(snd.volume * 100)}%</span>
        </div>
      </Row>
      <Row label="piano tones" help="Sound for notes from the computer keyboard and the on-screen piano.">
        <Choice name="piano tones" options={ON_OFF} value={snd.tones} onChange={(tones) => setSound({ tones })} />
      </Row>
      <Row label="tones for midi input" help="Off by default: your keyboard makes its own sound. Turn on for silent controllers or headphones on the computer.">
        <Choice name="midi tones" options={ON_OFF} value={snd.midiTones} onChange={(midiTones) => setSound({ midiTones })} />
      </Row>
      <Row label="metronome" help="Clicks on every beat once a test starts (accent every 4th). Always on in rhythm mode.">
        <Choice name="metronome" options={ON_OFF} value={snd.metronome} onChange={(metronome) => setSound({ metronome })} />
      </Row>
      <Row label="feedback sounds" help="A soft tick on a correct note, a low buzz on a wrong one.">
        <Choice name="feedback sounds" options={ON_OFF} value={snd.feedback} onChange={(feedback) => setSound({ feedback })} />
      </Row>
      <Row label="hear the target" help="Press space during a test to hear the current note or chord. It doesn't count as playing it.">
        <Choice name="hear the target" options={ON_OFF} value={snd.hint} onChange={(hint) => setSound({ hint })} />
      </Row>
      <h2 className="settings-section">Devices</h2>
      <Row label="midi devices" help="Devices are detected automatically when plugged in.">
        <div className="devices" data-testid="devices">
          {inputs.length === 0 ? (
            <span className="muted">none connected</span>
          ) : (
            inputs.map((d) => <div key={d.id}>{d.name}</div>)
          )}
          {lastNoteAt !== null && <small className="muted">last note received {Math.round((performance.now() - lastNoteAt) / 1000)}s ago</small>}
        </div>
      </Row>
      <Row
        label="middle C"
        help="Press middle C on your keyboard and say what it's labelled. Lines the keys up if your keyboard sends another octave, and sets the note naming to match."
      >
        <FindMiddleC keyShift={prefs.keyShift} onSave={(p) => save.mutate(p)} />
      </Row>
      <Row
        label="midi monitor"
        help={`Press a few keys to see what the keyboard sends. Middle C should read ${midiToName(60)} (note 60). If every note is off by the same amount, check the keyboard's transpose and octave shift settings.`}
      >
        <ol className="devices midi-monitor" data-testid="midi-monitor">
          {recent.length === 0 ? (
            <li className="muted">no notes yet</li>
          ) : (
            recent.map((n, i) => (
              <li key={i} className={n.duplicate ? 'muted' : undefined}>
                <span className="num">{midiToName(n.note)}</span> · note {n.note}
                {n.raw !== n.note && ` (sent ${n.raw})`} · channel {n.channel} · {n.device}
                {n.duplicate && ' · repeat, counted once'}
              </li>
            ))
          )}
        </ol>
      </Row>
    </div>
  )
}
