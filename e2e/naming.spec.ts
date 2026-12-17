import { expect, test } from '@playwright/test'
import { mockMidi } from './mockMidi'

test('middle C = C3 naming reaches every page', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('radiogroup', { name: 'note naming' }).getByRole('radio', { name: 'middle C = C3' }).click()
  // Client-side navigation, like clicking the nav.
  await page.getByTitle('songs').click()
  await page.getByTestId('song-twinkle').getByRole('link').click()
  await expect(page.locator('[data-testid="piano"] [data-midi="60"] .label')).toHaveText('C3')
  await page.getByRole('link', { name: 'monkeypiano home' }).click()
  await expect(page.locator('[data-testid="piano"] [data-midi="60"] .label')).toHaveText('C3')
  await page.reload()
  await expect(page.locator('[data-testid="piano"] [data-midi="60"] .label')).toHaveText('C3')
})

test('staff note names follow the naming', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('radiogroup', { name: 'note naming' }).getByRole('radio', { name: 'middle C = C3' }).click()
  await page.getByTitle('test').click()
  await page.goto('/?mode=count&count=25&names=always&chords=1&clef=treble&low=C4&high=C4')
  await expect(page.locator('.staff .mp-name text').first()).toHaveText('C3')
})

test('find middle C: an octave-shifted keyboard is lined up and the naming set', async ({ page }) => {
  await mockMidi(page)
  await page.goto('/settings')
  const wizard = page.getByTestId('find-middle-c')
  await wizard.getByRole('button', { name: 'find middle C' }).click()
  await page.evaluate(() => (window as any).__midi.noteOn(50)) // a D: not accepted
  await expect(wizard).toContainText('not a C')
  await page.evaluate(() => (window as any).__midi.noteOn(48)) // middle C, one octave down
  await wizard.getByRole('button', { name: 'C3' }).click()
  await expect(page.getByTestId('key-shift')).toHaveText('+1 oct')
  await expect(wizard).toContainText('middle C is C3')
  // The same key now reads as middle C.
  await page.evaluate(() => (window as any).__midi.noteOn(48))
  await expect(page.getByTestId('midi-monitor').locator('li').first()).toContainText('C3 · note 60 (sent 48)')
  // And it stays after a reload.
  await page.reload()
  await expect(page.getByTestId('key-shift')).toHaveText('+1 oct')
  await page.evaluate(() => (window as any).__midi.noteOn(48))
  await expect(page.getByTestId('midi-monitor').locator('li').first()).toContainText('note 60 (sent 48)')
})
