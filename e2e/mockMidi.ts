import { expect, type Page } from '@playwright/test'

/**
 * Replaces navigator.requestMIDIAccess with a fake MIDIAccess before the app loads.
 * Exposes window.__midi.{noteOn, noteOff, plug, unplug} to drive it from tests.
 */
export async function mockMidi(page: Page, opts: { connected?: boolean; unsupported?: boolean } = {}) {
  await page.addInitScript(({ connected, unsupported }) => {
    if (unsupported) {
      // @ts-expect-error removing the API on purpose
      delete Navigator.prototype.requestMIDIAccess
      return
    }
    const input: any = {
      id: 'casio-1',
      name: 'CASIO USB-MIDI',
      manufacturer: 'CASIO',
      type: 'input',
      state: connected ? 'connected' : 'disconnected',
      onmidimessage: null,
    }
    const inputs = new Map<string, any>()
    if (connected) inputs.set(input.id, input)
    const access: any = { inputs, outputs: new Map(), onstatechange: null, sysexEnabled: false }
    const send = (bytes: number[]) =>
      input.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp: performance.now(), target: input })
    ;(window as any).__midi = {
      noteOn: (n: number, v = 100) => send([0x90, n, v]),
      noteOff: (n: number) => send([0x80, n, 0]),
      send,
      plug: () => {
        input.state = 'connected'
        inputs.set(input.id, input)
        access.onstatechange?.({ port: input })
      },
      unplug: () => {
        input.state = 'disconnected'
        inputs.delete(input.id)
        access.onstatechange?.({ port: input })
      },
    }
    Navigator.prototype.requestMIDIAccess = () => Promise.resolve(access)
  }, { connected: opts.connected ?? true, unsupported: opts.unsupported ?? false })
}

/** MIDI notes of the current step (one for single notes, several for chords). */
export async function currentNotes(page: Page): Promise<number[]> {
  const staff = page.getByTestId('staff')
  await expect(staff).toHaveAttribute('data-current-midi', /\d/) // drawn once the music font loads
  return (await staff.getAttribute('data-current-midi'))!.split(',').map(Number)
}

export const currentMidi = async (page: Page) => (await currentNotes(page))[0]!

/** Plays every note of the current step over MIDI. */
export async function playCurrent(page: Page) {
  const notes = await currentNotes(page)
  await page.evaluate((ns) => ns.forEach((n) => (window as any).__midi.noteOn(n)), notes)
}

/** Counts oscillators started, to check which sounds play without listening. */
export async function countOscillators(page: Page) {
  await page.addInitScript(() => {
    ;(window as any).__osc = 0
    const orig = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function (this: AudioContext) {
      ;(window as any).__osc++
      return orig.call(this)
    }
  })
}
export const oscillators = (page: Page) => page.evaluate(() => (window as any).__osc as number)
