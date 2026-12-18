# monkeypiano

Sight-reading practice for piano, in the style of a typing test. Notes appear on a staff, you
play them on a MIDI keyboard (or your computer keyboard), and you're scored on speed and
accuracy. Songs mode drops notes onto the keys while the same notes scroll on a staff, and you
can import your own MIDI files.

![A test in progress: notes on a treble staff, with the current one highlighted above an on-screen piano](docs/screenshots/test.png)

![Songs mode: Ode to Joy on a staff, with the next notes falling onto the on-screen piano](docs/screenshots/songs.png)

Inspired by [Monkeytype](https://monkeytype.com), not affiliated with it, and sharing no code
with it.

## Quick start

Requires Node 20 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
```

Open the app in desktop Chrome or Edge (they have Web MIDI), plug in a USB-MIDI keyboard and
play the highlighted note. No MIDI keyboard? Play on your computer keyboard: `A S D F G H J K`
are the white keys from C to C.

There is no account and no server. Your settings, results and imported songs stay in your
browser.

## Contributing

Issues and pull requests are welcome. Before you open a PR, run `npm run typecheck`,
`npm run lint`, `npm test` and `npm run e2e` (first time: `npx playwright install chromium`).

`npm run lint` fails on code comments. Where a comment must stay, put
`eslint-disable-next-line local/no-comments` on the line before it.

## Credits

- [VexFlow](https://github.com/vexflow/vexflow) (MIT) draws the staff, with the
  [Bravura](https://github.com/steinbergmedia/bravura) music font (SIL OFL).
- [Tone.js MIDI](https://github.com/Tonejs/Midi) (MIT) reads MIDI files.
- [Instrument Sans](https://github.com/Instrument/instrument-sans) and
  [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (SIL OFL), through
  [Fontsource](https://fontsource.org).
- All other runtime dependencies are MIT, ISC, BSD-3-Clause or Unlicense.
- The built-in songs are public domain. Their simplified left hands were written for monkeypiano.

## License

[MIT](LICENSE)
