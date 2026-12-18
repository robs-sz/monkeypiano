export const CALIBRATE_MIN_TAPS = 4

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
