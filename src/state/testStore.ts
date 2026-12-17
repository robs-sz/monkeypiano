/**
 * Live test state. One TanStack Store holding the pure engine state; components subscribe
 * with selectors (e.g. just `errors`) so a note-on only re-renders what changed.
 */
import { createStore } from '@tanstack/react-store'
import { DEFAULT_CONFIG, type TestConfig } from '../lib/test/config'
import { createTest, playNote, revealName, tick } from '../lib/test/engine'

export const randomSeed = () => (Math.random() * 2 ** 31) | 0

export const testStore = createStore(createTest(DEFAULT_CONFIG, 1))

export function resetTest(config: TestConfig, seed = randomSeed(), weights?: Record<number, number>, only?: number[]): void {
  testStore.setState(() => createTest(config, seed, weights, only))
}

export function playTestNote(midi: number, time: number): void {
  const prev = testStore.state
  const next = playNote(prev, midi, time)
  if (next !== prev) testStore.setState(() => next)
}

export function tickTest(now = performance.now()): void {
  const prev = testStore.state
  const next = tick(prev, now)
  if (next !== prev) testStore.setState(() => next)
}

export function revealTestName(): void {
  const prev = testStore.state
  const next = revealName(prev)
  if (next !== prev) testStore.setState(() => next)
}
