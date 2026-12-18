# monkeypiano

Typing-test-style sight-reading practice for piano. Notes appear on a staff, you play them on a
MIDI keyboard (or your computer keyboard), and you're scored on speed (notes per minute) and
accuracy. There's also a songs mode with falling notes linked to the written score.

![A test in progress: notes on a treble staff, with the current one highlighted above an on-screen piano](docs/screenshots/test.png)

> **Inspired by [Monkeytype](https://monkeytype.com), not affiliated with it.** monkeypiano borrows
> Monkeytype's feel (a minimal, keyboard-first test that starts on your first keystroke, live
> stats, restart on Tab) and applies it to reading music. It's an independent project that
> shares no code with Monkeytype. If you type, go use [Monkeytype](https://monkeytype.com) and
> star [monkeytypegame/monkeytype](https://github.com/monkeytypegame/monkeytype): it's a
> wonderful open-source project, and this one wouldn't exist without it.

## Features

- **Sight-reading tests**: time, note-count and rhythm modes; treble, bass or grand staff; any
  major key; accidentals; 2- and 3-note chords; custom note ranges.
- **Learning aids**: note names on pause, learn mode that adds one note at a time, and smart
  practice that brings up the notes you miss most.
- **Songs**: falling notes plus a scrolling staff, wait-for-me or keep-time modes, sections that
  loop until you've learned them, listen mode, and MIDI file import.
- **Stats**: personal bests, progress charts and a weak-notes heatmap on a keyboard.
- **Works with any USB-MIDI keyboard** in Chrome or Edge, or with no keyboard at all.
- Everything stays in your browser (localStorage). No account, no server.

![Songs mode: Ode to Joy six notes in, with the played notes green on the staff and the next notes falling onto the on-screen piano](docs/screenshots/songs.png)

## Quick start

Requires Node 20+ (developed on Node 24).

```sh
npm install
npm run dev        # http://localhost:5173
```

Then open the app in desktop Chrome or Edge, plug in a MIDI keyboard and play the highlighted
note. No keyboard? Use `A S D F G H J K` on your computer keyboard.

| Script | What it does |
|---|---|
| `npm run dev` | dev server |
| `npm run build` | typecheck + production build into `dist/` |
| `npm test` | unit + component tests (Vitest, React Testing Library) |
| `npm run e2e` | Playwright end-to-end tests with a mocked MIDI keyboard (starts its own dev server on port 5199; first time run `npx playwright install chromium`) |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | fails on code comments (see Contributing) |

## How to play

- Play the highlighted note. The test starts on your first note.
- A right note turns green and the caret moves on. A wrong note flashes red, counts as an error,
  and the caret stays put.
- **Tab** or **Enter** restarts at any time, and starts the next test from the results screen.
- The line above the staff says what you're about to read ("25 notes · treble clef · C major").
  Beside it: the mode (time, notes, rhythm) and its length. **Esc** (or *options*) opens the rest:
  clef, key, range (with one-click presets such as *staff* or *ledger lines*), accidentals, chords,
  note names, octave, what a wrong note does, learn mode, smart practice and the tempo in rhythm mode. Your choices are saved, and the URL always describes the current test,
  so you can share it, for example `/?mode=time&duration=30&clef=bass&low=E2&high=C4`.
- **Results** and **History** show your weak notes on a keyboard: each key is tinted by how often
  you missed it (a name shown after a pause counts as half a miss). History's map covers your last
  30 tests, the same data smart practice uses.
- On a phone the staff shows 6 notes per line instead of 12, so they stay large enough to read.
- **Settings** holds defaults, the note range per clef, sound options and the theme. **History** shows
  personal bests, a progress chart per test group, and recent tests. Everything is stored in your
  browser's localStorage.

### Practice options

- **Key signature:** any major key. Notes come from the key's scale; with **accidentals** on, all
  twelve pitches are used. Each note shows its own accidental relative to the key signature
  (a natural sign when it cancels the key). Nothing carries over between notes, since there are no bar lines.
- **Chords** (2- or 3-note): strike all notes of a chord within 300 ms, in any order. On the
  **grand staff**, chords are split between the hands (left below middle C, right from middle C up).
  A wrong chord counts as a single error.
- **Note names** (helper for learning to read): a label above each note or chord, highest note on
  top, for example `G4 / E4 / C4`. Three settings, set with *note names* under **Esc** (options):
  **on pause** (default) shows the current note's name after 2 s without playing it (half a beat in
  rhythm mode), or right after a wrong note. **Always** labels every note. **Off** shows nothing.
  Tests played with names always on get their own personal bests ("with names"), so your
  unassisted reading bests stay honest.
- **Skip on error:** a wrong note marks the step missed and moves on (default: the caret waits).
- **Smart practice:** notes you missed or were slow on in your last 30 tests come up to 5× more often.
- **Learn mode:** starts with three landmark notes in your range (treble: C4 G4 C5; bass: C3 F3 C4;
  grand: F3 C4 G4) and adds one note after each test where you read every note at least 3 times
  and 90% right (a name shown after a pause counts as half a miss; with names always on, no note is
  added). The next note is the one fewest staff steps from what you know, naturals before sharps
  and flats, and the newest note comes up 3× as often. Progress is saved per clef; Settings can
  start it over. Learn-mode tests get their own personal bests.
- **Rhythm mode:** your first note starts a one-bar count-in (four clicks; it isn't scored), then
  play one step per click, starting on the next one.
  A step played within half a beat of its click is a hit, scored by how far off the beat it was;
  "on time" means within ±75 ms. A step nobody plays in time is a miss, and the caret moves on with
  the beat. Change the tempo with − / + under **Esc** (options). **Timing offset** (Settings): tap along to
  eight clicks once, and rhythm mode moves your notes earlier by your usual delay (speakers,
  keyboard and reaction together).
- Personal bests are grouped by mode, length, clef and practice type (single notes, chords, rhythm).
  Rhythm bests also depend on tempo and are ranked by % on time.

### Songs

**Songs** (in the menu) has falling notes: each note drops onto its key and reaches it when it's
due, while the same notes scroll on a staff above, so you link the falling bars to written music.
On a laptop screen the staff, the falling notes and the keys all fit without scrolling.

The line above the song names it with its current settings ("Ode to Joy · right hand · 75% · wait
for me"). Under it are the sections and **options** (or **Esc**), which opens the rest: hands,
waiting, speed, section size, the start bar and what shows. The chosen option in each row is
underlined. Your choices are kept in the URL.

- **Wait for me** (default): the song stops at each note or chord until you press all its keys.
  **Keep time**: the song plays on. Keys count within 0.2 s of their note, and notes that pass
  are missed. Speed 50%, 75% or 100%.
- **Starts at:** skip a long intro by picking the bar the song should start from. The list shows
  each bar with its first three steps, each step as its top note (`D4+3` is D4 with 3 lower notes
  under it). Type a bar number to jump to it. Both hands start there, and it's kept per song
  until you set it back to bar 1.
- **Sections:** pick *whole song* or a section (1, 2, 3…) of 1, 2, 4 or 8 bars. On a long song
  the numbers scroll sideways, and *whole song* stays at the left. A section loops until you play
  it at 90% or better, then the next one starts by itself. Learned sections get a ✓ (hover for
  the bars and your best). Built-in songs use their bar lines, imported MIDI files their time
  signatures (songs imported before this count every 4 notes as a bar; re-import for real bars).
  Section bests are kept apart from whole-song bests.
- **Show** turns the **staff**, the **whole score**, the **falling notes** and the **names** on
  and off (all but the whole score are on by default).
  - **Whole score** expands the staff to every line of the song, in a panel you can scroll freely
    while playing. It scrolls itself only when the song reaches a new line. On a section, the rest
    of the song is dimmed. Drag the panel's bottom-right corner to make it taller. The height is kept.
  - **Names** follow your note naming (C4 or C3 for middle C) and label the staff notes, the falling
    bars and every key in the song's range. On the grand staff, right-hand names sit above the top
    staff and left-hand names below the bottom staff. Under the piano, *the song as key names* lists
    the whole song as text (`C4 E4 G4 C3+E3+G3`, chords lowest first), with a copy button.
- **Falling notes** always show the next 3 seconds of the song. Until you resize them, they take
  the room between the staff and the keys. Drag the bottom-right corner to make them taller or
  shorter. The height is kept. Scroll up over them to look ahead in the song while it keeps
  playing (it says how many seconds ahead you are). Scroll back down or double-click to return to now.
- **Listen** (top right, next to the MIDI status) plays the song or section by itself (both hands,
  at the chosen speed) with the staff, falling notes and keys moving along. Nothing is scored.
  When it ends, or you press **stop** or Tab, the song starts over for you to play.
- Play the **right hand**, **left hand** or **both**. The hand you don't play plays itself
  (with piano tones on). The keys to press next light up on the on-screen piano.
- Comes with four public-domain pieces: Twinkle Twinkle, Ode to Joy, Minuet in G and the opening
  of Für Elise (left hands simplified where marked). **Import a MIDI file** to play anything
  else, for example an arrangement you've bought. Imported songs stay in your browser. With exactly
  two tracks, the higher one is the right hand. Otherwise notes from middle C up are.
- Each note on the staff turns green when you hit it, red when you missed it or pressed a wrong
  key first. A wrong key flashes red on the on-screen piano.
- Space pauses, Tab starts over. While a song plays, the sections stay visible but dimmed, and the
  options close. The best accuracy per song, mode, speed and hands is kept.

### Sounds

All synthesized in the browser (Web Audio), each with its own toggle in Settings:
piano tones for computer-keyboard and on-screen notes (on), tones for MIDI input (off: the CT-S1
has speakers), metronome in time/notes modes (off; always on in rhythm mode), feedback sounds
(off), and **Space** to hear the current target (on; it doesn't count as playing it).
Browsers only allow sound after you've pressed a key or clicked on the page once.

### Without a MIDI keyboard

- Computer keyboard, laid out like a DAW: `A S D F G H J K` = C D E F G A B C, `W E T Y U` = the
  black keys, `Z`/`X` = octave down/up. The current octave is shown under the piano, and the yellow
  "A" marks which key `A` plays.
- Or click/tap the on-screen piano.
- **Note naming** (Settings): middle C is C4 by default (scientific naming). Yamaha and some
  keyboard manuals call it C3; switch to that and every name in the app follows. Links keep the
  standard names. **Settings → find middle C**: press your keyboard's middle C and say what it's
  labelled; it sets the naming, and if the keyboard sends another octave (octave shift,
  transpose) it moves every MIDI note to line up.
- The same note arriving twice within 30 ms counts once (a keyboard in layer mode sends every key
  on two channels). **Settings → MIDI monitor** shows each note as it arrives (name, number,
  channel, device), to check that middle C reads C4 / note 60.
- The **grand staff needs a MIDI keyboard**: two staves are too much for the computer keyboard.
  Without one, a grand-staff test is played on the treble clef (with your treble range) and says
  so; your grand setting is kept and comes back as soon as a keyboard is plugged in.

## Connecting a Casio CT-S1 (or any USB-MIDI keyboard)

The CT-S1 is a class-compliant USB-MIDI device, so it needs no driver.

1. Connect the keyboard's USB port (the square Type-B port on the back) to your computer with a
   **USB data cable** (A-to-B, or C-to-B).
2. Switch the keyboard on.
3. Open the app in **desktop Chrome or Edge**, and allow MIDI access when the browser asks.
4. The header should show a green dot and a device name containing **CASIO**. Plugging in or
   unplugging while the app is open is detected automatically.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Header says **no web midi** | Your browser has no Web MIDI API. Safari and all iOS browsers lack it. Use desktop Chrome or Edge (Firefox needs a site permission add-on). |
| Header says **midi blocked** | You denied the permission prompt. Click the lock/site-settings icon in the address bar → MIDI devices → Allow, then reload. |
| Header says **no device** | The keyboard isn't visible to the OS. Check that it is switched on, and try another cable: many USB cables are **charging-only** and carry no data. Avoid unpowered hubs. On macOS, *Audio MIDI Setup → Window → Show MIDI Studio* should list the keyboard. |
| Device shows up but notes don't register | Close other apps that might hold the port exclusively (some DAWs on Windows). Notes are ignored while the tab is hidden. *Settings → midi devices* shows when the last note arrived. |
| Notes count as wrong but you played the right key | With **exact** octave the octave matters (a C4 on the staff is middle C). Set **octave** to **any** under **Esc** (options) to accept any octave. |
| No sound at all | Press any key or click the page once: browsers block audio until you interact with the page (a MIDI note doesn't count). Check the volume in Settings → sound. |
| Works on `localhost` but not on a LAN IP | Web MIDI needs a secure context: use `localhost` or HTTPS. |

## Project docs

- [docs/plan.md](docs/plan.md): architecture, data model, scoring definitions, milestones.

## Contributing

Issues and pull requests are welcome. Please run `npm run typecheck`, `npm run lint`, `npm test`
and `npm run e2e` before opening a PR.

The code has no comments: names and tests carry the meaning. `npm run lint` fails on any comment
(Oxlint for TypeScript, ESLint for CSS). Where a comment must stay, put
`eslint-disable-next-line local/no-comments` on the line before it.

## Credits

- [Monkeytype](https://monkeytype.com) ([source](https://github.com/monkeytypegame/monkeytype)),
  the typing test that inspired the whole idea. monkeypiano isn't affiliated with or endorsed by
  Monkeytype.
- [VexFlow](https://github.com/vexflow/vexflow) (MIT) renders the staff, with the
  [Bravura](https://github.com/steinbergmedia/bravura) music font (SIL OFL).
- [Tone.js MIDI](https://github.com/Tonejs/Midi) (MIT) reads imported MIDI files.
- [Instrument Sans](https://github.com/Instrument/instrument-sans) and
  [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (both SIL OFL), served through
  [Fontsource](https://fontsource.org).
- Every other runtime dependency is under MIT, ISC, BSD-3-Clause or the Unlicense.
  Run `npm ls --omit=dev --all` to list them.
- The built-in songs are public-domain compositions. Their simplified left hands were written
  for monkeypiano.

## License

[MIT](LICENSE)
