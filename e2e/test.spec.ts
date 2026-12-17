import { expect, test } from '@playwright/test'
import { currentMidi, mockMidi } from './mockMidi'

test('plays a full count test with MIDI and shows results', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?mode=count&count=25&clef=treble')
  await expect(page.getByTestId('midi-status')).toContainText('CASIO')
  await expect(page.getByTestId('progress')).toHaveText('0/25')

  // A wrong note first: counts as an error, caret stays.
  const first = await currentMidi(page)
  await page.evaluate((n) => (window as any).__midi.noteOn(n), first === 60 ? 62 : 60)
  // Note-off and velocity-0 note-on must be ignored.
  await page.evaluate((n) => {
    ;(window as any).__midi.noteOff(n)
    ;(window as any).__midi.noteOn(n, 0)
  }, first)
  expect(await currentMidi(page)).toBe(first)

  for (let i = 0; i < 25; i++) {
    const n = await currentMidi(page)
    await page.evaluate((m) => (window as any).__midi.noteOn(m), n)
    await page.waitForTimeout(20)
  }
  await expect(page).toHaveURL(/\/results\?id=/)
  await expect(page.getByTestId('accuracy')).toHaveText('96%')
  await expect(page.getByTestId('results-chart')).toBeVisible()

  // Tab goes to a new test with the same config.
  await page.keyboard.press('Tab')
  await expect(page).toHaveURL(/mode=count/)
  await expect(page.getByTestId('progress')).toHaveText('0/25')
})

test('falls back to the computer keyboard without Web MIDI', async ({ page }) => {
  await mockMidi(page, { unsupported: true })
  await page.goto('/?mode=time&duration=15&clef=treble&low=C4&high=C5')
  await expect(page.getByTestId('midi-status')).toContainText('no web midi')
  const keyFor: Record<number, string> = { 60: 'a', 62: 's', 64: 'd', 65: 'f', 67: 'g', 69: 'h', 71: 'j', 72: 'k' }
  for (let i = 0; i < 5; i++) await page.keyboard.press(keyFor[await currentMidi(page)]!)
  await expect(page.getByTestId('live-stats')).toContainText('100%')
  // Tab restarts.
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('progress')).toHaveText('15')
  await expect(page.getByTestId('live-stats')).not.toContainText('npm')
})

test('on-screen piano plays notes', async ({ page }) => {
  await mockMidi(page, { connected: false })
  await page.goto('/?mode=count&count=25')
  const n = await currentMidi(page)
  await page.locator(`[data-midi="${n}"]`).dispatchEvent('pointerdown')
  await expect(page.getByTestId('progress')).toHaveText('1/25')
})

test('detects a hot-plugged keyboard', async ({ page }) => {
  await mockMidi(page, { connected: false })
  await page.goto('/')
  await expect(page.getByTestId('midi-status')).toContainText('no device')
  await page.evaluate(() => (window as any).__midi.plug())
  await expect(page.getByTestId('midi-status')).toContainText('CASIO')
  await page.evaluate(() => (window as any).__midi.unplug())
  await expect(page.getByTestId('midi-status')).toContainText('no device')
})

test('search params drive the config and survive reload', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?clef=bass&mode=time&duration=60')
  await expect(page).toHaveURL(/low=C3/)
  await expect(page.getByTestId('progress')).toHaveText('60')
  await page.keyboard.press('Escape') // opens the options panel
  await page.getByRole('radio', { name: 'grand' }).click()
  await expect(page).toHaveURL(/clef=grand/)
  await expect(page).toHaveURL(/high=C5/)
})

test('visual feedback is applied within a frame of the MIDI event', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?mode=count&count=25')
  await expect(page.locator('.mp-note').first()).toBeVisible()
  const ms = await page.evaluate(() => {
    const staff = document.querySelector('[data-testid=staff]') as HTMLElement
    const first = document.querySelector('.mp-note') as SVGElement
    const t0 = performance.now()
    ;(window as any).__midi.noteOn(Number(staff.dataset.currentMidi))
    // The note is marked synchronously from the store subscription, no React render involved.
    if (!first.classList.contains('done')) return -1
    return performance.now() - t0
  })
  expect(ms).toBeGreaterThanOrEqual(0)
  expect(ms).toBeLessThan(16)
})

test('grand staff needs a MIDI keyboard; it comes back when one is plugged in', async ({ page }) => {
  await mockMidi(page, { connected: false })
  await page.goto('/?mode=count&count=25&clef=grand&low=C3&high=C5')
  await expect(page.getByTestId('test-title')).toContainText('treble clef')
  await expect(page.getByTestId('grand-blocked')).toBeVisible()
  await expect(page).toHaveURL(/clef=grand/) // the request is kept
  await page.keyboard.press('Escape')
  await expect(page.getByRole('radio', { name: 'grand' })).toBeDisabled()

  await page.evaluate(() => (window as any).__midi.plug())
  await expect(page.getByTestId('test-title')).toContainText('grand staff')
  await expect(page.getByTestId('grand-blocked')).toHaveCount(0)
  await expect(page.getByRole('radio', { name: 'grand' })).toBeEnabled()
})

test('a key sent twice (layer mode: two channels) counts once, and the monitor shows it', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/?mode=count&count=25')
  const midi = await currentMidi(page)
  await page.evaluate((n) => {
    const m = (window as any).__midi
    m.send([0x90, n, 100]) // channel 1
    m.send([0x91, n, 100]) // channel 2, same key
  }, midi)
  await expect(page.getByTestId('progress')).toHaveText('1/25')
  await expect(page.getByTestId('live-stats')).not.toContainText('error')
  await page.getByRole('link', { name: 'settings' }).click()
  const monitor = page.getByTestId('midi-monitor')
  await expect(monitor).toContainText(`note ${midi} · channel 2`)
  await expect(monitor).toContainText('repeat, counted once')
  await expect(monitor).toContainText(`note ${midi} · channel 1`)
})
