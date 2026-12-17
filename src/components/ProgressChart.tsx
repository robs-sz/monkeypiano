import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { pbScore, pbUnit } from '../lib/persist/storage'
import type { TestResult } from '../lib/test/scoring'

/** Score and accuracy over time for one group of comparable tests (oldest on the left). */
export function ProgressChart({ results }: { results: TestResult[] }) {
  const data = [...results]
    .sort((a, b) => a.date - b.date)
    .map((r, i) => ({
      n: i + 1,
      score: Math.round(pbScore(r)),
      accuracy: Math.round(r.accuracy),
      date: new Date(r.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    }))
  const unit = results[0] ? pbUnit(results[0]) : 'npm'
  return (
    <div className="chart" data-testid="progress-chart">
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: -10 }}>
          <CartesianGrid stroke="var(--sub-alt)" vertical={false} />
          <XAxis dataKey="n" stroke="var(--sub)" tickLine={false} fontSize={12} />
          <YAxis yAxisId="score" stroke="var(--sub)" axisLine={false} tickLine={false} fontSize={12} allowDecimals={false} />
          <YAxis yAxisId="acc" orientation="right" domain={[0, 100]} stroke="var(--sub)" axisLine={false} tickLine={false} fontSize={12} />
          <Tooltip
            contentStyle={{ background: 'var(--bg-alt)', border: 'none', borderRadius: 8, color: 'var(--text)' }}
            labelFormatter={(n, payload) => `test ${n} · ${payload?.[0]?.payload?.date ?? ''}`}
          />
          <Line type="linear" yAxisId="acc" dataKey="accuracy" name="accuracy %" stroke="var(--sub)" strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line type="linear" yAxisId="score" dataKey="score" name={unit} stroke="var(--main)" strokeWidth={3} dot={data.length < 30} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
