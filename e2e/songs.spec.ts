import tonejsMidi from '@tonejs/midi'
import { expect, test, type Page } from '@playwright/test'
import { mockMidi } from './mockMidi'

const { Midi: MidiFile } = tonejsMidi // a CommonJS package, from Node

/** Presses every key of the current step, then waits for the next one to come up. */
async function playStep(page: Page) {
  const play = page.getByTestId('play')
  const current = (await play.getAttribute('data-current')) ?? ''
  const before = await page.getByTestId('song-progress').textContent()
  await page.waitForTimeout(40) // a repeated key faster than 30 ms counts once (see DUPLICATE_MS)
  await page.evaluate((ns) => ns.forEach((n) => (window as any).__midi.noteOn(n)), current.split(',').map(Number))
  await expect(page.getByTestId('song-progress')).not.toHaveText(before!)
}

/** Hands, speed, what shows, section size and start bar are in the options panel (Esc). */
async function openOptions(page: Page) {
  const button = page.getByRole('button', { name: /^options/ })
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click()
}

test('wait mode: play a song through with the right hand', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/songs')
  await page.getByRole('link', { name: 'Twinkle, Twinkle, Little Star' }).click()
  await expect(page.getByRole('heading', { name: 'Twinkle, Twinkle, Little Star' })).toBeVisible()
  await openOptions(page)
  await page.getByRole('radiogroup', { name: 'hands' }).getByRole('radio', { name: 'right hand' }).click()
  await expect(page).toHaveURL(/hands=right/)
  await expect(page.getByTestId('waterfall')).toBeVisible()
  await expect(page.getByTestId('song-progress')).toHaveText('0/42')
  await page.evaluate(() => (window as any).__midi.noteOn(30)) // any key starts; it doesn't count
  await page.evaluate(() => (window as any).__midi.noteOn(62)) // now it's a wrong key (D; the song opens on C)
  await expect(page.getByTestId('song-stats')).toContainText('1 wrong')
  await expect(page.locator('[data-testid="piano"] .key.wrong')).toHaveAttribute('data-midi', '62')
  await playStep(page)
  await playStep(page)
  // Step 1 came after a wrong key: red. Step 2 was clean: green.
  const notes = page.locator('[data-testid="song-staff"] .mp-note')
  await expect(notes.nth(0)).toHaveClass(/missed/)
  await expect(notes.nth(1)).toHaveClass(/done/)
  await expect(notes.nth(1)).not.toHaveClass(/missed/)
  await expect(notes.nth(2)).toHaveClass(/current/)
  for (let i = 2; i < 42; i++) await playStep(page)
  await expect(page.getByTestId('song-done')).toContainText('98%') // 42 hits, 1 wrong
  await page.getByRole('link', { name: 'all songs' }).click()
  await expect(page.getByTestId('song-twinkle')).toContainText('98%')
})

test('import a MIDI file: it shows up and plays', async ({ page }) => {
  const file = new MidiFile()
  file.header.name = 'Two hands'
  const right = file.addTrack()
  right.addNote({ midi: 72, time: 0, duration: 0.5 }).addNote({ midi: 76, time: 0.5, duration: 0.5 })
  const left = file.addTrack()
  left.addNote({ midi: 48, time: 0, duration: 1 })
  await mockMidi(page)
  await page.goto('/songs')
  await page.getByTestId('midi-file').setInputFiles({ name: 'two.mid', mimeType: 'audio/midi', buffer: Buffer.from(file.toArray()) })
  await page.getByRole('link', { name: 'Two hands' }).click()
  await expect(page.getByTestId('song-progress')).toHaveText('0/2') // C3 + C5 together, then E5
  await page.evaluate(() => (window as any).__midi.noteOn(30))
  await playStep(page)
  await playStep(page)
  await expect(page.getByTestId('song-done')).toContainText('100%')
})

test('listen, key names, and switching the staff and falling notes off', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/play?song=twinkle&hands=right&speed=1')
  // Names are on by default: on the staff, on the keys, and as a list.
  await expect(page.locator('[data-testid="song-staff"] .mp-name').first()).toHaveText('C4')
  await expect(page.locator('[data-testid="piano"] [data-midi="67"] .label')).toHaveText('G4')
  await page.getByText('the song as key names').click()
  await expect(page.getByTestId('song-text').locator('pre')).toContainText('C4 C4 G4 G4 A4 A4 G4')

  await openOptions(page)
  await page.getByRole('button', { name: 'names' }).click()
  await expect(page).toHaveURL(/names=off/)
  await expect(page.locator('[data-testid="piano"] [data-midi="67"] .label')).toHaveCount(0)

  await page.getByRole('button', { name: 'staff', exact: true }).click()
  await expect(page.getByTestId('song-staff')).toHaveCount(0)
  await page.getByRole('button', { name: 'falling notes' }).click()
  await expect(page.getByTestId('waterfall')).toHaveCount(0)
  await page.getByRole('button', { name: 'staff', exact: true }).click()
  await expect(page.getByTestId('song-staff')).toBeVisible()

  // Listening plays the song by itself; keys don't score.
  await page.getByTestId('listen').click()
  await expect(page.getByTestId('play-hint')).toContainText('Listening')
  await page.evaluate(() => (window as any).__midi.noteOn(30))
  await expect(page.getByTestId('song-stats')).not.toContainText('wrong')
  await expect(page.getByTestId('song-progress')).not.toHaveText('0/42', { timeout: 5000 })
  await page.getByTestId('listen').click() // stop: back to the start, your turn
  await expect(page.getByTestId('song-progress')).toHaveText('0/42')
  await expect(page.getByTestId('play-hint')).toContainText('Play any key to start')
})

test('sections: a learned section moves on, a missed one loops', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/play?song=twinkle&hands=right')
  const sections = page.getByRole('radiogroup', { name: 'section', exact: true })
  await openOptions(page)
  await page.getByRole('radiogroup', { name: 'section size' }).getByRole('radio', { name: '1 bar' }).click()
  await sections.getByRole('radio', { name: 'section 1', exact: true }).click()
  await expect(page).toHaveURL(/bars=1/)
  await expect(page).toHaveURL(/section=1/)
  await expect(page.getByTestId('song-progress')).toHaveText('0/4') // bar 1: C4 C4 G4 G4
  await page.evaluate(() => (window as any).__midi.noteOn(30)) // start
  for (let i = 0; i < 4; i++) await playStep(page)
  // 100%: section 2 comes up and is already running.
  await expect(page).toHaveURL(/section=2/)
  await expect(page.getByTestId('play-hint')).toContainText('Section 1: 100%, learned')
  await expect(page.getByTestId('song-progress')).toHaveText('0/3') // bar 2: A4 A4 G4
  await expect(sections.getByRole('radio', { name: 'section 1', exact: true })).toHaveText('1 ✓')
  await page.evaluate(() => (window as any).__midi.noteOn(50)) // wrong
  for (let i = 0; i < 3; i++) await playStep(page)
  // 75%: section 2 again.
  await expect(page.getByTestId('play-hint')).toContainText('Section 2: 75%. Again')
  await expect(page).toHaveURL(/section=2/)
  await expect(page.getByTestId('song-progress')).toHaveText('0/3')
  await expect(page.getByTestId('song-stats')).not.toContainText('wrong')
})

test('whole score: every line of the staff, scrollable, following the song', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/play?song=twinkle&hands=right')
  await expect(page.locator('[data-testid="song-staff"] .staff-line')).toHaveCount(1)
  await openOptions(page)
  await page.getByRole('button', { name: 'whole score' }).click()
  await expect(page).toHaveURL(/score=on/)
  const lines = page.locator('[data-testid="song-staff"] .staff-line')
  await expect(lines).toHaveCount(6) // 42 steps, 8 to a line
  await expect(page.locator('[data-testid="song-staff"] .mp-note')).toHaveCount(42)
  await expect(lines.nth(0)).toHaveClass(/current-line/)
  await page.evaluate(() => (window as any).__midi.noteOn(30))
  for (let i = 0; i < 8; i++) await playStep(page)
  await expect(lines.nth(1)).toHaveClass(/current-line/)
  await expect(page.locator('[data-testid="song-staff"] .mp-note').nth(8)).toHaveClass(/current/)
  await expect(page.locator('[data-testid="song-staff"] .mp-note.done')).toHaveCount(8)
})

test('whole score on a section: still the whole song, the section in focus', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/play?song=twinkle&hands=right&bars=1&section=2&score=on')
  const notes = page.locator('[data-testid="song-staff"] .mp-note')
  await expect(page.locator('[data-testid="song-staff"] .staff-line')).toHaveCount(6)
  await expect(notes).toHaveCount(42)
  await expect(notes.nth(3)).toHaveClass(/outside/) // bar 1
  await expect(notes.nth(4)).toHaveClass(/current/) // bar 2 starts at step 5
  await expect(notes.nth(4)).not.toHaveClass(/outside/)
  await expect(notes.nth(7)).toHaveClass(/outside/) // bar 3
  await page.evaluate(() => (window as any).__midi.noteOn(30))
  await playStep(page)
  await expect(notes.nth(4)).toHaveClass(/done/)
  await expect(notes.nth(5)).toHaveClass(/current/)
})

test('whole score turns the staff on, and the staff off turns it off', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/play?song=twinkle&staff=off')
  await expect(page.getByTestId('song-staff')).toHaveCount(0)
  await openOptions(page)
  await page.getByRole('button', { name: 'whole score' }).click()
  await expect(page).toHaveURL(/staff=on/)
  await expect(page.locator('[data-testid="song-staff"] .staff-line')).not.toHaveCount(1)
  await page.getByRole('button', { name: 'staff', exact: true }).click()
  await expect(page).toHaveURL(/score=off/)
  await expect(page.getByTestId('song-staff')).toHaveCount(0)
})

test('falling notes: taller, and scrolling up looks ahead while the song plays', async ({ page }) => {
  await mockMidi(page)
  await page.setViewportSize({ width: 1440, height: 900 }) // a laptop
  await page.goto('/play?song=twinkle')
  const box = page.getByTestId('waterfall-box')
  // Never dragged: sized so the keys below it fit the window.
  await expect.poll(async () => (await page.getByTestId('piano').boundingBox())!.y + 60).toBeLessThan(900)
  expect((await box.boundingBox())!.height).toBeGreaterThanOrEqual(160)
  await expect(box).toHaveAttribute('data-ahead', '0')
  await box.hover()
  await page.mouse.wheel(0, -300) // up: 2 s further into the song
  await expect(box).toHaveAttribute('data-ahead', '2.0')
  await page.mouse.wheel(0, 150) // back down 1 s
  await expect(box).toHaveAttribute('data-ahead', '1.0')
  await box.dblclick()
  await expect(box).toHaveAttribute('data-ahead', '0')
  // At now, scrolling down scrolls the page as usual.
  const before = await page.evaluate(() => window.scrollY)
  await page.mouse.wheel(0, 300)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before)
})

test('start point: skip an intro, kept for the song', async ({ page }) => {
  const file = new MidiFile()
  file.header.name = 'Long intro'
  file.header.setTempo(120) // a bar is 2 s
  file.header.update()
  const right = file.addTrack()
  for (let t = 0; t < 8; t += 1) right.addNote({ midi: 79, time: t, duration: 0.5 }) // bars 1–4: G5s
  right.addNote({ midi: 62, time: 8, duration: 0.5 }).addNote({ midi: 64, time: 8.5, duration: 0.5 }).addNote({ midi: 66, time: 9, duration: 0.5 })
  const left = file.addTrack()
  left.addNote({ midi: 43, time: 0, duration: 8 }).addNote({ midi: 50, time: 8, duration: 2 })
  await mockMidi(page)
  await page.goto('/songs')
  await page.getByTestId('midi-file').setInputFiles({ name: 'intro.mid', mimeType: 'audio/midi', buffer: Buffer.from(file.toArray()) })
  await page.getByRole('link', { name: 'Long intro' }).click()
  await openOptions(page)
  await page.getByRole('radiogroup', { name: 'hands' }).getByRole('radio', { name: 'right hand' }).click()
  await expect(page.getByTestId('song-progress')).toHaveText('0/11')
  const startAt = page.getByTestId('start-at')
  await startAt.click()
  await page.getByRole('option', { name: 'bar 5 · D4 E4 F#4' }).click()
  await expect(page.getByRole('listbox')).toBeHidden()
  await expect(startAt).toHaveText('bar 5')
  await expect(page.getByTestId('song-progress')).toHaveText('0/3')
  await expect(page.getByTestId('play')).toHaveAttribute('data-current', '62')
  await page.reload()
  await expect(page.getByTestId('song-progress')).toHaveText('0/3')
  // From the keyboard: type the bar number, Enter picks it (and doesn't restart the song).
  await openOptions(page) // closed again after the reload
  await startAt.click()
  await expect(page.getByRole('option', { name: 'bar 5 · D4 E4 F#4' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('1')
  await page.keyboard.press('Enter')
  await expect(startAt).toHaveText('bar 1')
  await expect(page.getByTestId('song-progress')).toHaveText('0/11')
})
