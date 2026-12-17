import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts'
import type { SecondSample } from '../lib/test/scoring'

/** NPM (running average) and raw per-second rate, with errors as dots on a second axis. */
export function ResultsChart({ data }: { data: SecondSample[] }) {
  const errors = data.map((d) => ({ ...d, errors: d.errors > 0 ? d.errors : null }))
  return (
    <div className="chart" data-testid="results-chart">
      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart data={errors} margin={{ top: 10, right: 10, bottom: 0, left: -10 }}>
          <CartesianGrid stroke="var(--sub-alt)" vertical={false} />
          <XAxis dataKey="s" stroke="var(--sub)" tickLine={false} fontSize={12} />
          <YAxis yAxisId="npm" stroke="var(--sub)" axisLine={false} tickLine={false} fontSize={12} allowDecimals={false} />
          <YAxis yAxisId="err" orientation="right" stroke="var(--sub)" axisLine={false} tickLine={false} fontSize={12} allowDecimals={false} />
          <Tooltip
            contentStyle={{ background: 'var(--bg-alt)', border: 'none', borderRadius: 8, color: 'var(--text)' }}
            labelFormatter={(s) => `${s}s`}
          />
          <Line type="linear" yAxisId="npm" dataKey="raw" name="raw" stroke="var(--sub)" strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line type="linear" yAxisId="npm" dataKey="npm" name="npm" stroke="var(--main)" strokeWidth={3} dot={false} isAnimationActive={false} />
          <Scatter yAxisId="err" dataKey="errors" name="errors" fill="var(--error)" shape="cross" isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
