import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { useSelector } from '@tanstack/react-store'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTestSounds } from '../audio/useTestSounds'
import { Choice } from '../components/Choice'
import { LiveStats } from '../components/LiveStats'
import { OptionsPanel } from '../components/OptionsPanel'
import { Piano } from '../components/Piano'
import { Staff } from '../components/Staff'
import { onNote } from '../input/bus'
import { installComputerKeyboard, keyboardStore, setKeyboardOctave } from '../input/keyboard'
import { midiStore } from '../input/midi'
import { notePool } from '../lib/music/generate'
import { displayOctave, midiToName, octaveOf } from '../lib/music/notes'
import { historyQuery, prefsQuery, useSavePrefs, useSaveResult } from '../lib/persist/storage'
import { COUNT_IN_BEATS, COUNTS, DURATIONS, HESITATE_MS, testTitle, type TestConfig } from '../lib/test/config'
import { LEARN_MIN_SEEN, LEARN_TARGET, learnNotes, learnWeights, nextNote, passedLearnTest } from '../lib/test/learn'
import { beatMs, type TestState } from '../lib/test/engine'
import { computeStats, type TestResult } from '../lib/test/scoring'
import { configToSearch, resolveConfig, testSearchSchema, type TestSearch } from '../lib/test/search'
import { smartWeights } from '../lib/test/smart'
import { playTestNote, resetTest, testStore, tickTest } from '../state/testStore'

export const Route = createFileRoute('/')({
  validateSearch: testSearchSchema,
  loader: ({ context }) => context.queryClient.ensureQueryData(historyQuery),
  component: TestPage,
})

function TestPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/' })
  const { data: prefs } = useSuspenseQuery(prefsQuery)
  const savePrefs = useSavePrefs()
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const { mutate: saveResult } = useSaveResult()
  const { data: history } = useSuspenseQuery(historyQuery)
  // eslint-disable-next-line local/no-comments
  // Read at restart time. A ref, so a new result doesn't restart the test by itself.
  const historyRef = useRef(history)
  historyRef.current = history

  const midiMissing = useSelector(midiStore, (s) => s.status !== 'pending' && s.inputs.length === 0)
  // eslint-disable-next-line local/no-comments
  // The JSON round trip keeps the same object until the config changes, so effects don't re-run on every render.
  const requestedJson = JSON.stringify(resolveConfig(search, prefs))
  const requested = useMemo(() => JSON.parse(requestedJson) as TestConfig, [requestedJson])
  const grandBlocked = midiMissing && requested.clef === 'grand'
  const playJson = JSON.stringify(
    grandBlocked ? { ...requested, clef: 'treble', low: prefs.ranges.treble.low, high: prefs.ranges.treble.high } : requested,
  )
  const stableConfig = useMemo(() => JSON.parse(playJson) as TestConfig, [playJson])

  useEffect(() => {
    const full = configToSearch(requested)
    if (Object.entries(full).some(([k, v]) => search[k as keyof TestSearch] !== v)) {
      void navigate({ search: full, replace: true })
    }
  }, [requested, search, navigate])

  const learned = prefs.learned[stableConfig.clef]
  const pool = useMemo(() => notePool(stableConfig), [stableConfig])
  const learnJson = JSON.stringify(stableConfig.learn ? learnNotes(pool, learned, stableConfig.clef) : null)
  const learning = useMemo(() => JSON.parse(learnJson) as number[] | null, [learnJson])
  const learnedRef = useRef(learned)
  learnedRef.current = learned

  const restart = useCallback(() => {
    const smart = stableConfig.smart ? smartWeights(historyRef.current) : {}
    const focus = learning ? learnWeights(learnedRef.current, learning) : {}
    const weights = { ...smart }
    for (const [m, w] of Object.entries(focus)) weights[Number(m)] = (smart[Number(m)] ?? 1) * w
    resetTest(stableConfig, undefined, stableConfig.smart || learning ? weights : undefined, learning ?? undefined)
  }, [stableConfig, learning])
  useTestSounds(prefs.sound, stableConfig)

  const router = useRouter()
  useEffect(() => {
    void router.preloadRoute({ to: '/results', search: {} }).catch(() => {})
  }, [router])

  useEffect(() => {
    restart()
    setKeyboardOctave(octaveOf(stableConfig.low))
  }, [restart, stableConfig.low])

  const latencyRef = useRef(prefs.latencyMs)
  latencyRef.current = prefs.latencyMs
  useEffect(() => {
    const offNote = onNote((midi, _src, time) =>
      playTestNote(midi, time - (testStore.state.config.mode === 'rhythm' ? latencyRef.current : 0)),
    )
    const offKb = installComputerKeyboard()
    const timer = setInterval(() => tickTest(), 50)
    return () => {
      offNote()
      offKb()
      clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' && e.key !== 'Enter') return
      if (e.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return
      e.preventDefault()
      e.stopPropagation()
      restart()
    }
    // eslint-disable-next-line local/no-comments
    // Capture phase, so a focused button doesn't also get clicked by Enter.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [restart])

  const savedRef = useRef<TestState | null>(null)
  useEffect(() => {
    const sub = testStore.subscribe((s) => {
      if (s.status !== 'finished' || s.events.length === 0 || savedRef.current === s) return
      savedRef.current = s
      const stats = computeStats(s)
      const result: TestResult = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        date: Date.now(),
        config: s.config,
        ...stats,
      }
      if (s.only) {
        const all = notePool(s.config)
        const added = passedLearnTest(stats.noteStats, s.only, s.config.names === 'always') ? nextNote(all, s.only) : null
        result.learn = { notes: s.only, added, total: all.length }
        const before = learnedRef.current
        const next = [...before, ...s.only.filter((m) => !before.includes(m)), ...(added === null ? [] : [added])]
        if (next.length !== before.length) savePrefs.mutate({ learned: { ...prefsRef.current.learned, [s.config.clef]: next } })
      }
      saveResult(result, {
        onSuccess: () => void navigate({ to: '/results', search: { id: result.id } }),
      })
    })
    return () => sub.unsubscribe()
  }, [navigate, saveResult, savePrefs])

  const update = (patch: Partial<TestConfig>) => {
    if (grandBlocked && (patch.low !== undefined || patch.high !== undefined)) {
      const t = { ...prefs.ranges.treble, ...(patch.low !== undefined && { low: patch.low }), ...(patch.high !== undefined && { high: patch.high }) }
      if (t.low > t.high) [t.low, t.high] = [t.high, t.low]
      savePrefs.mutate({ ranges: { ...prefs.ranges, treble: t } })
      return
    }
    const next = { ...requested, ...patch }
    const { low, high, ...rest } = next
    const ranges = patch.clef ? prefs.ranges : { ...prefs.ranges, [next.clef]: { low, high } }
    savePrefs.mutate({ config: rest, ranges })
    const s = configToSearch(next)
    void navigate({ search: patch.clef ? { ...s, low: undefined, high: undefined } : s })
  }

  const status = useSelector(testStore, (s) => s.status)
  const possible = useCallback((m: number) => (learning ?? pool).includes(m), [learning, pool])
  const kbOctave = useSelector(keyboardStore, (s) => s.octave)

  const [optionsOpen, setOptionsOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || testStore.state.status === 'running') return
      e.preventDefault()
      setOptionsOpen((o) => !o)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className={`test-page status-${status}`}>
      <div className="title-row">
        <h1 data-testid="test-title">{testTitle(stableConfig)}</h1>
        <div className="quick" data-testid="config-bar">
          <Choice
            name="mode"
            options={[
              { value: 'time' as const, label: 'time' },
              { value: 'count' as const, label: 'notes' },
              { value: 'rhythm' as const, label: 'rhythm' },
            ]}
            value={stableConfig.mode}
            onChange={(mode) => update({ mode })}
          />
          {stableConfig.mode === 'time' ? (
            <Choice
              name="duration"
              options={DURATIONS.map((d) => ({ value: d, label: `${d}s` }))}
              value={stableConfig.duration}
              onChange={(duration) => update({ duration })}
            />
          ) : (
            <Choice
              name="length"
              options={COUNTS.map((n) => ({ value: n, label: String(n) }))}
              value={stableConfig.count}
              onChange={(count) => update({ count })}
            />
          )}
          <button
            type="button"
            className={optionsOpen ? 'options-toggle open' : 'options-toggle'}
            aria-expanded={optionsOpen}
            aria-controls="test-options"
            onClick={(e) => {
              setOptionsOpen((o) => !o)
              e.currentTarget.blur()
            }}
          >
            options <kbd>esc</kbd>
          </button>
        </div>
      </div>
      {grandBlocked && (
        <p className="muted center" data-testid="grand-blocked">
          Grand staff needs a MIDI keyboard. Playing on the treble clef until one is connected.
        </p>
      )}
      {learning && (
        <p className="muted center" data-testid="learn-line">
          Learning {learning.length} of {pool.length} notes: {learning.map((m) => midiToName(m)).join(' ')}.{' '}
          {learning.length < pool.length
            ? `Read each at least ${LEARN_MIN_SEEN} times, ${Math.round(LEARN_TARGET * 100)}% right, to add the next one.`
            : 'That is every note in this range.'}
        </p>
      )}
      {optionsOpen && <OptionsPanel config={stableConfig} onChange={update} grandDisabled={midiMissing} />}
      <LiveStats />
      <Staff
        clef={stableConfig.clef}
        musicKey={stableConfig.key}
        names={stableConfig.names}
        hesitateMs={stableConfig.mode === 'rhythm' ? Math.min(HESITATE_MS, beatMs(stableConfig) / 2) : HESITATE_MS}
      />
      <p className="hint" data-testid="hint">
        {status !== 'ready'
          ? '\u00a0'
          : stableConfig.mode === 'rhythm'
            ? `Play any note to start a ${COUNT_IN_BEATS}-click count-in, then one step per click at ${stableConfig.bpm} bpm.`
            : 'Play the first note to start.'}
        {status === 'ready' && prefs.sound.hint && (
          <>
            {' '}
            <kbd>space</kbd> plays it for you.
          </>
        )}
      </p>
      <Piano low={stableConfig.low} high={stableConfig.high} possible={possible} />
      <p className="kb-hint">
        Letters under the keys play them from your computer keyboard. <kbd>z</kbd> <kbd>x</kbd> move them an octave
        (now octave {displayOctave(kbOctave)}).
      </p>
    </div>
  )
}
