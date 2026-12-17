/**
 * Timing calibration: you tap along to metronome clicks, and the median distance from each tap
 * to its click is your usual delay (sound output, keyboard and you together). Rhythm mode then
 * moves every note earlier by that much.
 */

/** Taps needed for a usable calibration. */
export const CALIBRATE_MIN_TAPS = 4

/**
 * Median ms from each click to the tap nearest it, using only taps within half a beat of a
 * click. Null if there are too few such taps.
 */
export function latencyFromTaps(taps: number[], clicks: number[], beatMs: number): number | null {
  const offsets = taps
    .map((t) => clicks.reduce((best, c) => (Math.abs(t - c) < Math.abs(t - best) ? c : best), Infinity))
    .map((c, i) => taps[i]! - c)
    .filter((o) => Math.abs(o) < beatMs / 2)
    .sort((a, b) => a - b)
  if (offsets.length < CALIBRATE_MIN_TAPS) return null
  const mid = offsets.length / 2
  const median = offsets.length % 2 ? offsets[Math.floor(mid)]! : (offsets[mid - 1]! + offsets[mid]!) / 2
  return Math.round(median)
}
