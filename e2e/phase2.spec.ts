import { expect, test } from '@playwright/test'
import { countOscillators, currentMidi, currentNotes, mockMidi, oscillators, playCurrent } from './mockMidi'

test('plays a chord test on the grand staff with both hands', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?mode=count&count=25&clef=grand&chords=2&low=C3&high=C5')
  const first = await currentNotes(page)
  expect(first).toHaveLength(2)
  expect(first[0]).toBeLessThan(60)
  expect(first[1]).toBeGreaterThanOrEqual(60)
  // One note alone doesn't complete the chord.
  await page.evaluate((n) => (window as any).__midi.noteOn(n), first[0])
  await expect(page.getByTestId('progress')).toHaveText('0/25')
  for (let i = 0; i < 25; i++) {
    await playCurrent(page)
    await page.waitForTimeout(15)
  }
  await expect(page).toHaveURL(/\/results\?id=/)
  await expect(page.getByTestId('accuracy')).toHaveText('100%')
  await expect(page.getByText('25 notes · grand · chords')).toBeVisible()
})

test('skip on error moves the caret past a wrong note', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?mode=count&count=25&onError=advance')
  const n = await currentMidi(page)
  await page.evaluate((m) => (window as any).__midi.noteOn(m), n === 60 ? 62 : 60)
  await expect(page.getByTestId('progress')).toHaveText('1/25')
  await expect(page.locator('.mp-note.missed')).toHaveCount(1)
})

test('rhythm mode scores timing and misses late steps', async ({ page }) => {
  // A fake clock makes beats land exactly, independent of machine load.
  await page.clock.install()
  await mockMidi(page)
  await page.goto('/?mode=rhythm&count=25&bpm=240')
  await currentNotes(page)
  await page.clock.pauseAt(Date.now() + 1000) // freeze time; it only moves with runFor
  await expect(page.getByTestId('hint')).toContainText('240 bpm')
  await expect(page.getByTestId('test-title')).toContainText('25 notes at 240 bpm')
  // The first note starts a one-bar count-in (4 beats of 250 ms); it doesn't count.
  await playCurrent(page)
  await expect(page.getByTestId('progress')).toHaveText('count-in 4')
  await page.clock.runFor(1000)
  // 20 steps: on the beat, except every 4th one 100 ms late (a hit, but not "on time").
  for (let i = 0; i < 20; i++) {
    if (i > 0) await page.clock.runFor(i % 4 === 0 ? 350 : i % 4 === 1 && i > 1 ? 150 : 250)
    await playCurrent(page)
  }
  // Stop playing: the last 5 steps run out of time.
  await page.clock.runFor(3000)
  await expect(page).toHaveURL(/\/results\?id=/)
  await expect(page.getByTestId('timing-chart')).toBeVisible()
  // 25 timed steps: 20 hits, 5 misses; 4 of the hits were 100 ms late.
  await expect(page.getByTitle('hits / misses')).toHaveText('20/5')
  await expect(page.getByTestId('on-time')).toHaveText('64%') // 16 / 25
  await expect(page.getByText('rhythm 25 @ 240 bpm · treble')).toBeVisible()
})

test('key signatures, smart and chords are in the shareable URL', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?key=Eb&smart=true&chords=3&low=C4&high=C6')
  await expect(page).toHaveURL(/key=Eb/)
  await expect(page).toHaveURL(/smart=true/)
  await expect(page.getByTestId('test-title')).toContainText('Eb major · 3-note chords')
  await page.keyboard.press('Escape') // opens the options panel
  await expect(page.getByLabel('key signature')).toHaveValue('Eb')
  expect(await currentNotes(page)).toHaveLength(3)
  await page.getByLabel('key signature').selectOption('A')
  await expect(page).toHaveURL(/key=A(&|$)/)
})

test('sounds: tones for the computer keyboard, silence for MIDI by default, feedback when enabled', async ({ page }) => {
  await countOscillators(page)
  await mockMidi(page)
  await page.goto('/?mode=count&count=25&low=C4&high=C5')
  await page.keyboard.press('Shift') // a user gesture unlocks audio
  const keyFor: Record<number, string> = { 60: 'a', 62: 's', 64: 'd', 65: 'f', 67: 'g', 69: 'h', 71: 'j', 72: 'k' }
  await page.keyboard.press(keyFor[await currentMidi(page)]!)
  const afterKeyboard = await oscillators(page)
  expect(afterKeyboard).toBeGreaterThan(0)

  await playCurrent(page) // MIDI, tones off for MIDI by default
  expect(await oscillators(page)).toBe(afterKeyboard)

  await page.keyboard.press('Space') // hear the target
  const afterHint = await oscillators(page)
  expect(afterHint).toBeGreaterThan(afterKeyboard)
  await expect(page.getByTestId('progress')).toHaveText('2/25') // the hint didn't count

  await page.goto('/settings')
  await page.getByRole('radiogroup', { name: 'feedback sounds' }).getByRole('radio', { name: 'on' }).click()
  await page.goto('/?mode=count&count=25&low=C4&high=C5')
  await page.keyboard.press('Shift')
  const before = await oscillators(page)
  await playCurrent(page)
  expect(await oscillators(page)).toBeGreaterThan(before)
})

test('history shows a progress chart per test group', async ({ page }) => {
  await mockMidi(page)
  for (let run = 0; run < 2; run++) {
    await page.goto('/?mode=count&count=25&clef=treble&chords=1')
    for (let i = 0; i < 25; i++) {
      await playCurrent(page)
      await page.waitForTimeout(10)
    }
    await expect(page).toHaveURL(/\/results/)
  }
  await page.goto('/history')
  await expect(page.getByTestId('progress-chart')).toBeVisible()
  await expect(page.getByLabel('test group')).toHaveValue('count-25n-treble-notes')
})

test('note-name helper: always, on pause, off', async ({ page }) => {
  await mockMidi(page)
  const label = (page: import('@playwright/test').Page) => page.locator('[data-testid=staff-current] .mp-name.current')

  await page.goto('/?mode=count&count=25&names=always&chords=2&clef=grand&low=C3&high=C5')
  const notes = await currentNotes(page)
  const expected = await page.evaluate((ns) => ns.length, notes)
  await expect(label(page).locator('text')).toHaveCount(expected)
  await expect(label(page)).toHaveCSS('opacity', '1')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('names-toggle').getByRole('radio', { name: 'always' })).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')

  await page.clock.install()
  await page.goto('/?mode=count&count=25&names=hesitate&chords=1')
  await currentNotes(page)
  await page.clock.pauseAt(Date.now() + 1000)
  // Playing the note moves on; the next name stays hidden until a 2 s pause...
  await playCurrent(page)
  await page.clock.runFor(1900)
  await expect(label(page)).not.toHaveClass(/reveal/)
  await page.clock.runFor(200)
  await expect(label(page)).toHaveClass(/reveal/)
  await expect(label(page)).toHaveCSS('opacity', '1')
  // ...or a wrong note.
  await playCurrent(page)
  await expect(label(page)).not.toHaveClass(/reveal/)
  const n = (await currentNotes(page))[0]!
  await page.evaluate((m) => (window as any).__midi.noteOn(m), n === 60 ? 62 : 60)
  await expect(label(page)).toHaveClass(/reveal/)

  await page.goto('/?mode=count&count=25&names=off')
  await currentNotes(page)
  await expect(page.locator('.mp-name')).toHaveCount(0)
})

test('tests with names always on get their own personal-best group', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?mode=count&count=25&names=always&chords=1&clef=treble')
  for (let i = 0; i < 25; i++) {
    await playCurrent(page)
    await page.waitForTimeout(10)
  }
  await expect(page).toHaveURL(/\/results/)
  await expect(page.getByText('25 notes · treble · with names')).toBeVisible()
})

test('options panel: Esc toggles it, changes apply to the URL, tempo steps in rhythm mode', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?mode=rhythm&count=25&bpm=60')
  await currentNotes(page)
  await expect(page.getByTestId('options')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('options')).toBeVisible()
  await page.getByRole('button', { name: 'faster' }).click()
  await expect(page.getByTestId('bpm')).toHaveText('70 bpm')
  await expect(page).toHaveURL(/bpm=70/)
  await page.getByRole('button', { name: /options/ }).click()
  await expect(page.getByTestId('options')).toHaveCount(0)
})

test('range presets set the range in one click', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?clef=treble&low=C4&high=C5')
  await currentNotes(page)
  await page.keyboard.press('Escape')
  const presets = page.getByTestId('range-presets')
  await expect(presets.getByRole('radio', { name: 'middle C up' })).toHaveAttribute('aria-checked', 'true')
  await presets.getByRole('radio', { name: 'staff', exact: true }).click()
  await expect(page).toHaveURL(/low=E4&high=F5/)
  await expect(presets.getByRole('radio', { name: 'staff', exact: true })).toHaveAttribute('aria-checked', 'true')
})

test('learn mode starts with landmarks and adds a note after a good test', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?mode=count&count=50&clef=treble&low=C4&high=C5&key=C&accidentals=false&learn=true&names=off')
  await expect(page.getByTestId('learn-line')).toContainText('Learning 3 of 8 notes: C4 G4 C5')
  for (let i = 0; i < 50; i++) {
    expect([60, 67, 72]).toContain(await currentMidi(page))
    await playCurrent(page)
  }
  await expect(page).toHaveURL(/\/results\?id=/)
  await expect(page.getByTestId('learn-result')).toContainText('New note: D4')
  await page.getByTestId('next-test').click()
  await expect(page.getByTestId('learn-line')).toContainText('Learning 4 of 8 notes: C4 D4 G4 C5')
})

test('timing calibration: tap along to the clicks, rhythm mode uses the delay', async ({ page }) => {
  await page.clock.install()
  await mockMidi(page)
  await page.goto('/settings')
  await page.clock.pauseAt(Date.now() + 1000)
  await expect(page.getByTestId('latency')).toHaveText('0 ms')
  await page.getByRole('button', { name: 'calibrate' }).click()
  // Clicks every 600 ms from one beat after the start; four to count in, then tap the next
  // eight, each 40 ms late.
  await page.clock.runFor(600 + 4 * 600 + 40)
  for (let i = 0; i < 8; i++) {
    if (i > 0) await page.clock.runFor(600)
    await page.evaluate(() => (window as any).__midi.noteOn(60))
  }
  await page.clock.runFor(1200)
  await expect(page.getByTestId('latency')).toHaveText('+40 ms')
  await expect(page.getByTestId('calibrate')).toContainText('40 ms after the click')
})
