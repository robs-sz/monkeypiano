# Reference projects: research notes

Reviewed 2026-12-09 from source tarballs on GitHub (HEAD of the default branch) and public pages.
Nothing here is copied code; it records approaches and lessons only.

## 1. raghav-wd/snowypiano

- **License:** MIT. **Status:** early prototype, last push 2023-09, ~12 stars. Live: raghav-wd.github.io/snowypiano.
- **Stack:** CRA (react-scripts 5), React 17, Redux + thunk, styled-components + Tailwind, TypeScript.
- **MIDI:** raw `navigator.requestMIDIAccess()` inside a `useMidi` hook. Handles note-on vel 0 as note-off, but
  matches `status === 144` / `128` exactly, so **only MIDI channel 1 works**. `onstatechange` only records the
  port info; it never binds `onmidimessage` on newly connected inputs, so **hot-plug is broken**. The hook is
  called from several other hooks, so MIDI access is requested and listeners are bound more than once.
- **Note generation:** `Math.random()` row index 0-16 on one treble staff; no key signatures or accidentals.
- **Staff rendering:** hand-made. Absolutely positioned SVG note glyphs in divs over CSS staff lines, with a 0.3 s
  CSS transition on `left` so notes slide left as the head is consumed (11-note window).
- **Scoring:** none in practice. The "Tracker" (hits/misses) panel is hardcoded (123 / 2). Correctness compares
  only the **letter name** (`charAt(0)`), so octave and accidentals are ignored.
- **UX worth borrowing:** 22 themes as a typed token object (primary/secondary/text/note/ledger/clef colours plus
  an optional texture); a wiggle animation (150 ms) on the head note for a wrong press; a sliding note queue; a
  piano "visualizer" that lights keys from both MIDI and the computer keyboard.
- **Pitfalls:** state machine split across hooks via `useEffect([isKeyDown])` (missed or duplicated presses);
  `keydown` listeners never removed; `e.key` mapping (layout-dependent, auto-repeat not filtered); desktop only
  (a hard "not supported on mobile" overlay).

## 2. ftrain/sightreading

- **License:** LGPL-3.0. **Status:** active (last push 2025-12), ~17 stars. Live: ftrain.github.io/sightreading.
- **Stack:** Vite + TypeScript (no framework, a 2.3k-line `main.ts`), Verovio (WASM, MusicXML to SVG), Tone.js
  (metronome and sampler), tonal, @tonejs/midi, Vitest + Playwright.
- **MIDI:** a `MidiHandler` class. Masks the status byte (`status & 0xf0`, so all channels work), treats
  `0x90` vel 0 as note-off, and **re-scans the inputs on every `statechange`**, so hot-plug works. It saves the
  chosen device id in localStorage and auto-selects the first device. Caveat: the selected device is not used to
  filter messages, so every input fires.
- **Note generation:** procedural. Scale-degree melodies plus a left-hand chord pattern, built as MusicXML and then
  rendered. A 23-level curriculum (C major whole notes, then rhythms, then the circle of fifths), with RH, LH and
  then both hands for each concept. Uses `Math.random` (not seeded).
- **Staff rendering:** Verovio renders a full grand-staff score to SVG. A highlighter colours notes teal or red.
  The WASM payload is heavy and the build is MusicXML-centric.
- **Scoring:** a `PerformanceTracker` with per-beat expected-note sets counts correct, wrong, early and missed
  notes and gives accuracy. Mastery: 3 clean repetitions to advance a level; tempo goes up 5 BPM after 3 plays
  (20-200 BPM range).
- **UX worth borrowing:** a 4-3-2-1 count-off; "forgiving timing" (early notes accepted); auto tempo
  progression; device preference persisted.
- **Pitfalls:** note matching on **string names** with an ad-hoc flat-to-sharp normaliser (enharmonic edge cases
  such as E# and B#); `docs/ARCHITECTURE.md` describes modules that are not in the tree (docs drift); a
  monolithic main file. Because of LGPL, using any of its code would impose copyleft obligations, so treat it as
  ideas only.

## 3. leafo/sightreading.training

- **License:** **none.** There is no LICENSE file and `package.json` says `"UNLICENSED"`, so it is all rights
  reserved: read for ideas only. **Status:** mature and active (last push 2026-07), ~545 stars. Live:
  sightreading.training.
- **Stack:** React 18 (class components), react-router 6, esbuild, Chart.js, soundfont-player, a mersennetwister
  PRNG, pegjs (song DSL). The backend is MoonScript/Lapis + PostgreSQL (accounts, stats, songs) built with tup.
- **MIDI:** the cleanest parser of the five. It masks the type and channel, treats note-on vel 0 as note-off,
  handles **CC64 sustain** (notes held by the pedal are not re-triggered), and **ignores note-on while
  `document.hidden`**. The main app binds one chosen input (restored by device **name** from config) but has no
  `statechange` handling, so after hot-plug you re-pick the device. A separate MIDI-monitor page does handle
  `statechange` and uses `addEventListener`. Also has MIDI output (forwarding and a metronome on channel 10) and a
  **latency calibration page** (tap against a metronome and measure the offset).
- **Note generation:** a family of generators (random notes with a skewed distribution, hand-span-limited chords,
  triads, progressions, intervals, sweep and steps), all seeded via MersenneTwister. A buffer is pre-filled and
  `shift()` + `pushRandom()` runs on each hit.
- **Staff rendering:** custom React/SVG. Clef and accidental SVG assets, a ledger-line component and a
  whole-note component. Notes scroll horizontally (`SlideToZero` animation); there is also a timed "scroll mode"
  where notes that leave the screen count as misses.
- **Scoring:** `NoteStats` tracks hits, misses, streak, a running average hit time (outliers above 10x avg + 1 s
  are excluded) and **per-note hit/miss and average time**, with a stats lightbox ("ratios" and "timings" tabs).
  A hit happens when the touched set matches the head column. In notes mode a miss is only recorded **on release
  of all keys**, so one wrong chord counts as one miss.
- **UX worth borrowing:** an `anyOctave` option; skip-note hotkey (plays the answer via MIDI out); an on-screen
  keyboard; computer-keyboard mapping in tracker (Renoise) style with two rows giving about 2.5 octaves; settings
  presets; a MIDI monitor page; latency check.
- **Pitfalls:** per-note stats **strip the octave** (`C4` and `C5` merge), so "weakest notes" loses the info that
  matters most for reading; keyboard input uses the deprecated `keyCode`; hot-plug needs a manual re-pick.

## 4. philippotto/Piano-Trainer ("SheetMusicTutor")

- **License:** MIT (GitHub reports NOASSERTION, but the LICENSE file is the MIT text). **Status:** unmaintained
  since 2018, ~253 stars.
- **Stack:** React 16, webpack/Babel 6, freezer-js store, VexFlow 1.2 (canvas), Chartist, Bootstrap 3, Karma.
- **MIDI:** binds `inputs[0]` at startup, with a device dropdown. **No `statechange` handling**: if no device is
  connected at load it errors and you reload. Requests `{ sysexEnabled: true }`, which is unnecessary and brings
  a scarier permission prompt. Filters Active Sensing (0xFE). Uses numeric status ranges (`<=143` is off,
  `<=159` is on, so all channels work); vel 0 is treated as off. A 2 s watchdog warns "device found but no
  messages". It compares the **set of held keys** with the desired chord exactly. Releasing a key never counts as
  a failure, and a `justHadSuccess` flag stops one wrong chord from logging several failures.
- **Note generation:** a level ladder of 3-note windows (treble C4-E4, then F4-A4 ... ; bass likewise). The user
  level comes from their event history; chord-size ranges and key signatures are configurable; rhythm mode is
  separate (tap space).
- **Staff rendering:** VexFlow on `<canvas>` with a grand staff, a **full redraw on every update**, HiDPI
  handled via devicePixelRatio, and a debounced resize.
- **Scoring:** every attempt `{success, keys, time, keySignature}` is appended to localStorage. The score
  multiplies success, chord size, 1/time² and key difficulty. It shows average time of the last 10, success rate
  and charts over time.
- **UX worth borrowing:** a "no messages from device" watchdog with an actionable hint; a progress chart; an
  animated score counter; star animation on success; "notes won't form typical chords, so you must read".
- **Pitfalls:** unbounded localStorage event log (grows forever, parsed on every load); sysex permission; canvas
  full redraws; global mutable store.

## 5. davidcellis/sightreadingpractice

- **License:** MIT, plus `LICENCE_EXT` (MIT, CREPE pitch-tracker code). **Status:** inactive since 2021, ~13
  stars. Live: dcellismusic.com/sightreading.
- **Stack:** vanilla ES classes + jQuery/Bootstrap 4, webpack, VexFlow 1.2.89 (SVG), WebMidi.js 2.x,
  TensorFlow.js (experimental audio pitch detection with CREPE).
- **MIDI:** WebMidi.js `enable()`, then `addListener('noteon', 'all')` on **every input present at enable
  time**. New devices are not attached (no hot-plug), and note-off is never used. Vel-0 handling is delegated to
  WebMidi.js and was not verified here.
- **Note generation:** **seeded Mersenne Twister** (the seed is shown and reproducible). Settings: key, clef,
  range low/high, accidental frequency, **transposition** (for transposing instruments). Generates a page of bars.
- **Staff rendering:** VexFlow SVG renders the whole page once (`Formatter.FormatAndDraw` per bar). Feedback
  recolours the note **in place** by finding its SVG element by id and setting stroke/fill on child `path`s **by
  positional index** (stem = 0, head = 1, accidental = 2).
- **Scoring:** monkeytype-like. **Any key press advances the cursor**: the note is marked correct or incorrect
  and play moves on, with no blocking on errors. At the end of the page the next note regenerates. There are no
  aggregate stats.
- **UX worth borrowing:** a reproducible seed (share or replay a drill); transposition setting; audio-input
  fallback idea (mic pitch detection) for acoustic pianos.
- **Pitfalls:** positional SVG path indexing is brittle (whole notes have no stem, VexFlow versions change the
  DOM). Use VexFlow's per-note style API or ids/classes on note groups instead. There is no hot-plug.

## 6. TypePiano (closed source)

- Product Hunt listing (maker Wenbo Sun, 2026): "Learn to read piano sheet music as naturally as typing". Short
  drills (5-10 min a day), instant accuracy feedback, **streaks**, adjustable difficulty / note sets / clefs,
  works with a **computer keyboard or MIDI** (MIDI not required); Capterra also mentions mobile. Tagged "free
  options"; pricing details are not public. Low traction (about 2 upvotes, 4 followers).
- **Could not reach the site:** typepiano.net returned 404 and www.typepiano.net had an expired TLS certificate
  at review time. Its stack, scoring formula and modes are unknown, and are not guessed here.

## Borrow (ideas, not code)

1. **One MIDI service, created once** (outside React and owned by a TanStack Store). Mask status with `& 0xf0`
   (all channels), treat `0x90` vel 0 as note-off, ignore 0xFE/0xF8, and handle CC64 for held-note bookkeeping.
2. **Hot-plug:** on every `statechange` (and initially) re-bind every input with `addEventListener`
   (idempotent), refresh the device list, and auto-pick the saved device **by name** (ids are not stable across
   sessions on every OS) or else the first one. Default to "listen to all inputs" and let a picker narrow it.
3. **No-messages watchdog** (Piano-Trainer): "CT-S1 connected but silent? Check USB mode / another app holding
   the port."
4. **Ignore input while `document.hidden`** (leafo) to avoid ghost scores while the tab is hidden.
5. Compare **MIDI numbers**, never note-name strings. Keep spelling (C#/Db) only for rendering.
6. **Seeded PRNG** (MT or a small mulberry32/sfc32) with the seed shown in results, so a test can be replayed or
   shared (Monkeytype-like "repeat test").
7. Per-note stats keyed by **MIDI number (with octave)**: hits, misses, mean and median reaction time; exclude
   outlier gaps (for example >10x mean + 1 s, as leafo does) so idle pauses don't skew NPM.
8. **One wrong chord = one miss** (dedupe until release or success); key release never counts as an error.
9. Monkeytype flow: the caret advances on any press (davidcellis), with a "stop on error" option (leafo /
   Piano-Trainer style) as a setting; wiggle the head note on a miss (snowypiano).
10. Sliding note queue with buffer pre-fill plus shift/push (leafo, snowypiano) to suit an endless time mode.
11. Themes as typed token objects, including staff-specific tokens (note, ledger, clef, correct, wrong).
12. Optional extras from the mature apps: anyOctave mode, skip-note hotkey, count-off, latency calibration, MIDI
    monitor/debug page, transposition setting.
13. Level windows of about 3 adjacent notes (Piano-Trainer) are a good preset system for "note sets".

## Avoid

- Exact `status === 144` checks (channel 1 only) and binding only `inputs[0]` at startup.
- Requesting `sysex: true`: it is not needed for notes and adds a harsher permission prompt.
- Calling `requestMIDIAccess` from a React hook that several components use (duplicate listeners, StrictMode
  double-mounts). Keep it in a singleton and expose subscriptions.
- Driving game logic through `useEffect` on boolean state flips. Process events synchronously in a reducer or
  store action and let React only render.
- Full VexFlow re-render per keypress or canvas redraws. Render a window once to SVG, then toggle classes or
  styles on note groups (or re-render only on window shift). Don't index SVG child paths by position.
- Letter-only or octave-stripped correctness and stats.
- `keyCode` / `e.key` for the computer-keyboard piano. Use `e.code` (layout-independent physical keys) and drop
  `e.repeat`.
- Unbounded localStorage event logs. Store per-test summaries plus capped history (or IndexedDB).
- Verovio/MusicXML pipeline (heavy WASM, LGPL) for single-note drills, because VexFlow (MIT) is enough.
- Copying from leafo (no license) or ftrain (LGPL) at all. MIT repos still need attribution if any code is
  reused.

## License summary

| Project | License | Code reuse | Notes |
|---|---|---|---|
| raghav-wd/snowypiano | MIT | OK with attribution | prototype quality; ideas > code |
| ftrain/sightreading | LGPL-3.0 | avoid (copyleft) | Verovio itself is LGPL too |
| leafo/sightreading.training | none (UNLICENSED) | **not allowed** | all rights reserved; ideas only |
| philippotto/Piano-Trainer | MIT | OK with attribution | GitHub shows NOASSERTION; file is MIT |
| davidcellis/sightreadingpractice | MIT (+ MIT CREPE) | OK with attribution | old VexFlow 1.x API |
| TypePiano | proprietary / closed | n/a | site unreachable at review time |
| VexFlow (our dep) | MIT | n/a | |
