import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { z } from 'zod'
import { playTone, unlockAudio } from '../audio/audio'
import { BarPicker } from '../components/BarPicker'
import { Choice } from '../components/Choice'
import { Field } from '../components/OptionsPanel'
import { Piano } from '../components/Piano'
import { clefFor, SongStaff } from '../components/SongStaff'
import { Waterfall, type WaterfallHandle } from '../components/Waterfall'
import { onNote } from '../input/bus'
import { installComputerKeyboard, setKeyboardOctave } from '../input/keyboard'
import { octaveOf } from '../lib/music/notes'
import {
  bestKey,
  sectionBestKey,
  songBestsQuery,
  songsQuery,
  songStartsQuery,
  useSaveSongBest,
  useSetSongStart,
} from '../lib/persist/songs'
import { prefsQuery } from '../lib/persist/storage'
import {
  accuracyOf,
  advance,
  createPlayer,
  listen,
  pause,
  PLAY_MODES,
  press,
  start,
  type PlayerState,
} from '../lib/songs/player'
import { HAND_CHOICES, handPlays, sectionsOf, songFrom, startChoices, stepsOf, stepsText } from '../lib/songs/song'

const SPEEDS = [0.5, 0.75, 1] as const
const SECTION_SIZES = [1, 2, 4, 8] as const
/** A section is learned (and the next one comes up) at this accuracy or better. */
export const SECTION_PASS = 90
const onOff = z.enum(['on', 'off']).default('on').catch('on')
const offOn = z.enum(['on', 'off']).default('off').catch('off')
/** What the page shows, each switched on and off in the test bar (and kept in the URL). */
const SHOW = [
  { key: 'staff', label: 'staff' },
  { key: 'score', label: 'whole score' },
  { key: 'falling', label: 'falling notes' },
  { key: 'names', label: 'names' },
] as const

export const Route = createFileRoute('/play')({
  validateSearch: z.object({
    song: z.string().default('twinkle').catch('twinkle'),
    hands: z.enum(HAND_CHOICES).default('both').catch('both'),
    mode: z.enum(PLAY_MODES).default('wait').catch('wait'),
    speed: z.coerce
      .number()
      .pipe(z.union([z.literal(0.5), z.literal(0.75), z.literal(1)]))
      .default(0.75)
      .catch(0.75),
    staff: onOff,
    /** The staff expanded to every line, scrollable. */
    score: offOn,
    falling: onOff,
    names: onOff,
    /** Bars per section. */
    bars: z.coerce
      .number()
      .pipe(z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8)]))
      .default(4)
      .catch(4),
    /** The section to practise, from 1; 0 is the whole song. */
    section: z.coerce.number().int().min(0).default(0).catch(0),
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(songsQuery),
      context.queryClient.ensureQueryData(songBestsQuery),
      context.queryClient.ensureQueryData(prefsQuery),
      context.queryClient.ensureQueryData(songStartsQuery),
    ]),
  component: PlayPage,
})

/** The parts of the player state the page shows; the rest only drives the canvas. */
const uiOf = (s: PlayerState) => ({
  status: s.status,
  index: s.index,
  hits: s.hits,
  misses: s.misses,
  wrong: s.wrong,
  marks: s.marks,
  listening: s.listening,
})
type Ui = ReturnType<typeof uiOf>
const sameUi = (a: Ui, b: Ui) => (Object.keys(a) as (keyof Ui)[]).every((k) => a[k] === b[k])

/** Restarts a key's CSS animation (`lit`, `wrong`) on the on-screen piano. */
function flashKey(midi: number, cls: string) {
  const el = document.querySelector<HTMLElement>(`[data-testid="piano"] [data-midi="${midi}"]`)
  el?.classList.remove(cls)
  void el?.offsetWidth
  el?.classList.add(cls)
}

function PlayPage() {
  const search = Route.useSearch()
  const { hands, mode, speed } = search
  const names = search.names === 'on'
  const navigate = useNavigate({ from: '/play' })
  const { data: songs } = useSuspenseQuery(songsQuery)
  const { data: bests } = useSuspenseQuery(songBestsQuery)
  const { data: prefs } = useSuspenseQuery(prefsQuery)
  const saveBest = useSaveSongBest()
  const { data: starts } = useSuspenseQuery(songStartsQuery)
  const setStart = useSetSongStart()
  const fullSong = songs.find((s) => s.id === search.song)
  const startAt = fullSong ? (starts[fullSong.id] ?? 0) : 0
  const choices = useMemo(() => (fullSong ? startChoices(fullSong, hands, startAt) : []), [fullSong, hands, startAt])
  // The song from its chosen start on: everything below plays this.
  const song = useMemo(() => fullSong && songFrom(fullSong, startAt), [fullSong, startAt])

  const notes = song?.notes ?? []
  const steps = useMemo(() => stepsOf(notes, hands), [notes, hands])
  const pitches = notes.map((n) => n.midi)
  const low = pitches.length ? Math.min(...pitches) : 60
  const high = pitches.length ? Math.max(...pitches) : 72
  const mine = useMemo(() => new Set(steps.flatMap((s) => s.notes.map((n) => n.midi))), [steps])
  const possible = useCallback((m: number) => mine.has(m), [mine])
  const clef = useMemo(() => clefFor(steps), [steps])
  const songKey = bestKey(search.song, `${mode}@${speed}`, hands)
  const sections = useMemo(() => sectionsOf(steps, song?.bars, search.bars), [steps, song, search.bars])
  const sectionNo = search.section <= sections.length ? search.section : 0
  const section = sectionNo ? sections[sectionNo - 1]! : null
  // The section tabs scroll sideways on long songs ("whole song" stays pinned at the start):
  // keep the current one in view, fade the edges that hide more, and let a mouse wheel scroll it.
  const sectionTabs = useRef<HTMLDivElement>(null)
  // The header's slot for page actions (it's in the root layout, so found after mounting).
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  // Set-once options (hands, speed, what shows) sit in a panel, so the music fits the screen.
  // Esc toggles it, as on the test page; not while a song plays.
  const [optionsOpen, setOptionsOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || state.current.status === 'playing') return
      if (e.target instanceof HTMLElement && e.target.closest('[data-own-keys]')) return
      e.preventDefault()
      setOptionsOpen((o) => !o)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => setHeaderSlot(document.getElementById('header-slot')), [])
  useEffect(() => {
    const tabs = sectionTabs.current
    const active = tabs?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (!tabs || !active || active === tabs.firstElementChild) return
    const pinned = (tabs.firstElementChild as HTMLElement).offsetWidth
    const left = active.offsetLeft // the strip is position: relative, its offsetParent
    if (left < tabs.scrollLeft + pinned || left + active.offsetWidth > tabs.scrollLeft + tabs.clientWidth) {
      tabs.scrollTo({ left: left - (tabs.clientWidth + pinned) / 2 + active.offsetWidth / 2, behavior: 'smooth' })
    }
  }, [sectionNo, sections.length])
  useEffect(() => {
    const tabs = sectionTabs.current
    if (!tabs) return
    const edges = () => {
      tabs.dataset.moreLeft = String(tabs.scrollLeft > 1)
      tabs.dataset.moreRight = String(tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 1)
    }
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || tabs.scrollWidth <= tabs.clientWidth) return
      e.preventDefault()
      tabs.scrollLeft += e.deltaY
    }
    edges()
    const ro = new ResizeObserver(edges)
    ro.observe(tabs)
    tabs.addEventListener('scroll', edges, { passive: true })
    tabs.addEventListener('wheel', wheel, { passive: false })
    return () => {
      ro.disconnect()
      tabs.removeEventListener('scroll', edges)
      tabs.removeEventListener('wheel', wheel)
    }
  }, [sections.length])
  const key = section ? sectionBestKey(songKey, search.bars, sectionNo) : songKey
  const playSteps = useMemo(() => (section ? steps.slice(section.from, section.to) : steps), [steps, section])
  // Every note sounding in the section, both hands (the waterfall shows them, the other hand plays them).
  const playNotes = useMemo(
    () => (section ? notes.filter((n) => n.time >= section.start - 0.03 && n.time < section.end - 0.03) : notes),
    [notes, section],
  )
  /** What the last run of a section came to, shown until the next one ends. */
  const [sectionResult, setSectionResult] = useState<string | null>(null)

  const state = useRef<PlayerState>(createPlayer(playSteps, mode))
  const [ui, setUi] = useState(() => uiOf(state.current))
  // A song starting (played or listened to) closes the panel, so the music gets the room.
  useEffect(() => {
    if (ui.status === 'playing') setOptionsOpen(false)
  }, [ui.status])
  const waterfall = useRef<WaterfallHandle>(null)
  const sound = useRef(prefs.sound)
  sound.current = prefs.sound

  const set = useCallback((next: PlayerState) => {
    state.current = next
    setUi((prev) => (sameUi(prev, uiOf(next)) ? prev : uiOf(next)))
  }, [])
  // Looping a section or moving on to the next starts right away (after the falling lead-in).
  const autoStart = useRef(false)
  const restart = useCallback(() => {
    const fresh = createPlayer(playSteps, mode)
    set(autoStart.current ? start(fresh) : fresh)
    autoStart.current = false
  }, [set, playSteps, mode])
  const startListening = () => {
    unlockAudio()
    set(listen(playSteps, mode))
  }
  useEffect(restart, [restart])
  useEffect(() => void (mine.size && setKeyboardOctave(octaveOf(Math.min(...mine)))), [mine])

  // Keys → player (and their sound); computer keyboard as a fallback.
  useEffect(() => {
    const off = onNote((midi, source) => {
      if (source === 'midi' ? sound.current.midiTones : sound.current.tones) playTone(midi)
      const next = press(state.current, midi)
      if (next.wrong > state.current.wrong) flashKey(midi, 'wrong')
      set(next)
    })
    const offKb = installComputerKeyboard()
    return () => {
      off()
      offKb()
    }
  }, [set])

  // Space starts or pauses; Tab / Enter start over.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      unlockAudio()
      if (e.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return
      if (e.target instanceof HTMLElement && e.target.closest('[data-own-keys]')) return
      if (e.code === 'Space') {
        e.preventDefault()
        const s = state.current
        set(s.status === 'playing' ? pause(s) : start(s))
      } else if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        restart()
      }
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', unlockAudio, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', unlockAudio, true)
    }
  }, [set, restart])

  // The clock: every frame, move the song on, play the other hand, redraw.
  useEffect(() => {
    let last = performance.now()
    let id = 0
    const frame = (now: number) => {
      const prev = state.current
      const next = advance(prev, ((now - last) / 1000) * speed)
      last = now
      if (next.position > prev.position && (sound.current.tones || next.listening)) {
        // The hand you're not playing plays itself; when listening, both do.
        const due = playNotes.filter(
          (n) => (next.listening || !handPlays(hands, n.hand)) && n.time > prev.position && n.time <= next.position,
        )
        if (due.length) playTone(due.map((n) => n.midi), Math.min(2, Math.max(0.4, due[0]!.duration / speed)))
        if (next.listening) due.forEach((n) => flashKey(n.midi, 'lit'))
      }
      if (next !== prev) set(next)
      waterfall.current?.draw(next)
      // Light the keys to press now.
      const want =
        next.status === 'finished' || next.listening ? [] : (next.steps[next.index]?.notes ?? []).map((n) => n.midi)
      document.querySelectorAll<HTMLElement>('[data-testid="piano"] .key').forEach((el) => {
        const m = Number(el.dataset.midi)
        el.classList.toggle('target', want.includes(m) && !next.pending.includes(m))
      })
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [playNotes, hands, speed, set])

  const setSearch = (patch: Partial<typeof search>) => void navigate({ search: { ...search, ...patch }, replace: true })
  const setSearchRef = useRef(setSearch)
  setSearchRef.current = setSearch
  const pickSection = (patch: Partial<typeof search>) => {
    setSectionResult(null)
    setSearch(patch)
  }

  // Save the score once a song is finished. After listening, it's your turn: start over.
  const savedFor = useRef<PlayerState | null>(null)
  useEffect(() => {
    // The live state, not just `ui`: a restart in this same commit has already replaced the run.
    if (ui.status !== 'finished' || state.current.status !== 'finished' || savedFor.current === state.current) return
    if (state.current.listening) return restart()
    savedFor.current = state.current
    const accuracy = accuracyOf(state.current)
    saveBest.mutate({ key, accuracy })
    if (!sectionNo) return
    // A section loops until it's learned, then the next one comes up.
    const passed = accuracy >= SECTION_PASS
    const last = sectionNo === sections.length
    setSectionResult(
      !passed
        ? `Section ${sectionNo}: ${accuracy}%. Again, ${SECTION_PASS}% moves you on.`
        : last
          ? `Section ${sectionNo}: ${accuracy}%, learned. That was the last one: try the whole song.`
          : `Section ${sectionNo}: ${accuracy}%, learned. On to section ${sectionNo + 1}.`,
    )
    autoStart.current = true
    if (passed && !last) setSearchRef.current({ section: sectionNo + 1 })
    else restart()
  }, [ui.status, key, saveBest, restart, sectionNo, sections.length])

  if (!song) {
    return (
      <div className="empty">
        <h1>Song not found</h1>
        <p>
          It may have been deleted. <Link to="/songs">Pick another song</Link>.
        </p>
      </div>
    )
  }

  const accuracy = accuracyOf(ui)
  const best = bests[key]

  return (
    <div
      className={`play-page status-${ui.status}`}
      data-testid="play"
      data-current={playSteps[ui.index]?.notes.map((n) => n.midi).join(',') ?? ''}
    >
      <div className="title-row">
        <h1 data-testid="song-title">
          {song.title}
          <span className="title-meta">
            {' '}
            · {hands === 'both' ? 'both hands' : `${hands} hand`} · {speed * 100}% · {mode === 'wait' ? 'wait for me' : 'keep time'}
          </span>
        </h1>
        <div className="quick" data-testid="sections">
          <span className="control-label">practise</span>
          <div className="choice section-tabs" role="radiogroup" aria-label="section" ref={sectionTabs}>
            {[0, ...sections.map((_, i) => i + 1)].map((n) => {
              const sec = n ? sections[n - 1]! : null
              const b = n ? bests[sectionBestKey(songKey, search.bars, n)] : bests[songKey]
              const learned = n > 0 && b !== undefined && b >= SECTION_PASS
              const bars = sec ? (sec.firstBar === sec.lastBar ? `bar ${sec.firstBar}` : `bars ${sec.firstBar}–${sec.lastBar}`) : 'whole song'
              return (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={n === sectionNo}
                  aria-label={n ? `section ${n}` : 'whole song'}
                  title={b === undefined ? bars : `${bars} · best ${b}%`}
                  className={['opt', n === sectionNo && 'active', learned && 'learned'].filter(Boolean).join(' ')}
                  onClick={(e) => {
                    pickSection({ section: n })
                    e.currentTarget.blur()
                  }}
                >
                  {n ? (learned ? `${n} ✓` : n) : 'whole song' /* taste-skill-ignore: a text check mark, learned */}
                </button>
              )
            })}
          </div>
          <button
            type="button"
            className={optionsOpen ? 'options-toggle open' : 'options-toggle'}
            aria-expanded={optionsOpen}
            aria-controls="play-options"
            onClick={(e) => {
              setOptionsOpen((o) => !o)
              e.currentTarget.blur()
            }}
          >
            options <kbd>esc</kbd>
          </button>
        </div>
      </div>

      {optionsOpen && (
        <section className="options" id="play-options" aria-label="song options" data-testid="play-options">
          <div className="options-group">
            <h2>What you play</h2>
            <Field label="hands">
              <Choice
                name="hands"
                options={HAND_CHOICES.map((h) => ({ value: h, label: h === 'both' ? 'both hands' : `${h} hand` }))}
                value={hands}
                onChange={(h) => setSearch({ hands: h })}
              />
            </Field>
            <Field label="waiting">
              <Choice
                name="play mode"
                options={[
                  { value: 'wait' as const, label: 'wait for me' },
                  { value: 'play' as const, label: 'keep time' },
                ]}
                value={mode}
                onChange={(m) => setSearch({ mode: m })}
              />
            </Field>
            <Field label="speed">
              <Choice
                name="speed"
                options={SPEEDS.map((v) => ({ value: v, label: `${v * 100}%` }))}
                value={speed}
                onChange={(v) => setSearch({ speed: v })}
              />
            </Field>
          </div>
          <div className="options-group">
            <h2>Sections</h2>
            <Field label="sections of">
              <Choice
                name="section size"
                options={SECTION_SIZES.map((v) => ({ value: v, label: v === 1 ? '1 bar' : `${v} bars` }))}
                value={search.bars}
                onChange={(v) => pickSection({ bars: v, section: search.section ? 1 : 0 })}
              />
            </Field>
            <Field label="starts at">
              <BarPicker
                choices={choices}
                value={startAt}
                onChange={(time) => {
                  setSectionResult(null)
                  setStart.mutate({ id: fullSong!.id, start: time })
                  setSearch({ section: 0 })
                }}
              />
            </Field>
            <h2 className="options-subhead">What you see</h2>
            <Field label="show">
              <div className="choice toggles" role="group" aria-label="show">
              {SHOW.map(({ key: k, label }) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={search[k] === 'on'}
                  className={search[k] === 'on' ? 'opt active' : 'opt'}
                  onClick={(e) => {
                    const v = search[k] === 'on' ? 'off' : 'on'
                    // The whole score is the staff, expanded: one needs the other.
                    setSearch({
                      [k]: v,
                      ...(k === 'score' && v === 'on' && { staff: 'on' as const }),
                      ...(k === 'staff' && v === 'off' && { score: 'off' as const }),
                    })
                    e.currentTarget.blur()
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            </Field>
          </div>
        </section>
      )}

      {headerSlot &&
        createPortal(
          <button
            type="button"
            className="listen"
            data-testid="listen"
            aria-pressed={ui.listening}
            title={ui.listening ? 'Stop, back to the start, your turn' : 'Hear the song (or section) played for you'}
            onClick={(e) => {
              if (ui.listening) restart()
              else startListening()
              e.currentTarget.blur()
            }}
          >
            <span className="listen-icon" aria-hidden="true">
              {ui.listening ? '■' : '▶'}
            </span>
            {ui.listening ? 'stop' : 'listen'}
          </button>,
          headerSlot,
        )}
      <div className="live-stats song-stats" data-testid="song-stats">
        <span className="progress" data-testid="song-progress">
          {ui.index}/{playSteps.length}
        </span>
        {ui.hits + ui.wrong + ui.misses > 0 && <span title="accuracy">{accuracy}%</span>}
        {ui.wrong > 0 && <span className="err">{ui.wrong} wrong</span>}
        {mode === 'play' && ui.misses > 0 && <span className="err">{ui.misses} missed</span>}
      </div>

      {ui.status === 'finished' ? (
        <section className="song-done" data-testid="song-done">
          <h2>
            {accuracy}% {best !== undefined && best <= accuracy ? '· your best at this setting' : ''}
          </h2>
          <p className="muted">
            {ui.hits} of {playSteps.length} steps played
            {ui.wrong ? `, ${ui.wrong} wrong ${ui.wrong === 1 ? 'key' : 'keys'}` : ''}
            {mode === 'play' && ui.misses ? `, ${ui.misses} missed` : ''}.
            {best !== undefined && best > accuracy ? ` Best at this setting: ${best}%.` : ''}
          </p>
          <div className="actions">
            <button type="button" className="button" onClick={restart}>
              again <kbd>tab</kbd>
            </button>
            <Link to="/songs" className="button">
              all songs
            </Link>
          </div>
        </section>
      ) : (
        search.staff === 'on' && (
          <SongStaff
            // The whole score is always the whole song, with the section in focus.
            {...(search.score === 'on' && section
              ? {
                  steps,
                  index: section.from + ui.index,
                  marks: [...Array<undefined>(section.from), ...ui.marks],
                  focus: [section.from, section.to] as const,
                }
              : { steps: playSteps, index: ui.index, marks: ui.marks })}
            clef={clef}
            wrong={ui.wrong}
            names={names}
            expanded={search.score === 'on'}
          />
        )
      )}

      <p className="hint" data-testid="play-hint">
        {sectionResult && !ui.listening && ui.status !== 'paused'
          ? sectionResult
          : ui.listening
          ? ui.status === 'paused'
            ? 'Paused. Space carries on, tab stops listening.'
            : 'Listening. Space pauses, tab stops so you can play.'
          : ui.status === 'ready'
            ? 'Play any key to start, or listen first. Space pauses, tab starts over.'
            : ui.status === 'paused'
              ? 'Paused. Space carries on.'
              : ' '}
      </p>
      {search.falling === 'on' && (
        <Waterfall ref={waterfall} low={low} high={high} notes={playNotes} hands={hands} names={names} />
      )}
      <Piano low={low} high={high} possible={possible} names={names} />

      <details className="song-text" data-testid="song-text">
        <summary>the song as key names</summary>
        <pre>{stepsText(playSteps)}</pre>
        <button
          type="button"
          className="link-button"
          onClick={() => void navigator.clipboard?.writeText(stepsText(playSteps))}
        >
          copy
        </button>
      </details>
    </div>
  )
}
