import { CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { ON_TIME_MS } from '../lib/test/scoring'

/** Rhythm mode: each step's offset from its beat (misses drawn at the edge, in red). */
export function TimingChart({ offsets, beatMs }: { offsets: (number | null)[]; beatMs: number }) {
  const half = Math.round(beatMs / 2)
  const hits = offsets.flatMap((o, i) => (o === null ? [] : [{ step: i + 1, offset: o }]))
  const misses = offsets.flatMap((o, i) => (o === null ? [{ step: i + 1, offset: half }] : []))
  return (
    <div className="chart" data-testid="timing-chart">
      <ResponsiveContainer width="100%" height={220}>
        <ScatterChart margin={{ top: 10, right: 10, bottom: 0, left: -6 }}>
          <CartesianGrid stroke="var(--sub-alt)" vertical={false} />
          <ReferenceArea y1={-ON_TIME_MS} y2={ON_TIME_MS} fill="var(--correct)" fillOpacity={0.08} />
          <ReferenceLine y={0} stroke="var(--sub)" />
          <XAxis type="number" dataKey="step" name="note" stroke="var(--sub)" tickLine={false} fontSize={12} domain={[1, offsets.length]} allowDecimals={false} />
          <YAxis type="number" dataKey="offset" name="ms" unit="ms" stroke="var(--sub)" tickLine={false} fontSize={12} domain={[-half, half]} ticks={[-half, -ON_TIME_MS, 0, ON_TIME_MS, half]} />
          <Tooltip
            contentStyle={{ background: 'var(--bg-alt)', border: 'none', borderRadius: 8, color: 'var(--text)' }}
            cursor={false}
          />
          <Scatter name="hit" data={hits} fill="var(--main)" isAnimationActive={false} />
          <Scatter name="miss" data={misses} fill="var(--error)" shape="cross" isAnimationActive={false} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  )
}
