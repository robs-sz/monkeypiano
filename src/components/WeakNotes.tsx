import { isBlackKey, midiToName, pitchClass } from '../lib/music/notes'
import { useKeyboardLayout } from './keyboardLayout'
import { missScore, rankWeakest, type NoteStat } from '../lib/test/scoring'

export function WeakNotes({ stats, testId }: { stats: NoteStat[]; testId?: string }) {
  const lo = stats.length ? Math.min(...stats.map((n) => n.midi)) : 60
  const hi = stats.length ? Math.max(...stats.map((n) => n.midi)) : 72
  const { ref, keys, whites, keyW, blackW, blackLeft } = useKeyboardLayout(lo, hi, 30)
  if (stats.length === 0) return <p className="muted">Not enough notes played yet.</p>
  const byMidi = new Map(stats.map((n) => [n.midi, n]))
  const weakest = rankWeakest(stats)
  const rate = (n: NoteStat | undefined) => (n ? Math.min(1, missScore(n) / Math.max(n.seen, 1)) : 0)
  const tint = (n: NoteStat | undefined) =>
    !n
      ? undefined
      : rate(n) === 0
        ? { background: 'var(--key-white)' }
        : { background: `color-mix(in srgb, var(--error) ${Math.round(30 + 70 * rate(n))}%, var(--key-white))` }
  const title = (m: number) => {
    const n = byMidi.get(m)
    if (!n) return `${midiToName(m)}: not played`
    return `${midiToName(m)}: ${n.errors} missed, ${n.reveals ?? 0} names shown, seen ${n.seen}×`
  }

  return (
    <div className="weak" data-testid={testId}>
      <div className="heat-wrap" ref={ref}>
      <div className="heat" role="img" aria-label="miss rate per key" style={{ width: whites.length * keyW }}>
        {whites.map((m) => (
          <span
            key={m}
            className={byMidi.has(m) ? 'hk white played' : 'hk white'}
            style={{ width: keyW, ...tint(byMidi.get(m)) }}
            title={title(m)}
          >
            {(pitchClass(m) === 0 || weakest.some((w) => w.midi === m)) && <span className="hk-label">{midiToName(m)}</span>}
          </span>
        ))}
        {keys.filter(isBlackKey).map((m) => (
          <span
            key={m}
            className={byMidi.has(m) ? 'hk black played' : 'hk black'}
            title={title(m)}
            style={{ left: blackLeft(m), width: blackW, ...tint(byMidi.get(m)) }}
          />
        ))}
      </div>
      </div>
      <table className="weak-list" data-testid="weakest">
        <thead>
          <tr>
            <th>note</th>
            <th className="num">missed</th>
            <th className="num">names shown</th>
            <th className="num">avg time</th>
          </tr>
        </thead>
        <tbody>
          {weakest.map((n) => (
            <tr key={n.midi}>
              <td>{midiToName(n.midi)}</td>
              <td className="num">
                {n.errors}
                <span className="unit"> / {n.seen}</span>
              </td>
              <td className="num">{n.reveals ?? 0}</td>
              <td className="num">{n.avgMs === null ? '–' : `${(n.avgMs / 1000).toFixed(2)} s`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
