import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { ProgressChart } from '../components/ProgressChart'
import { historyQuery, pbScore, pbUnit, personalBests, useClearHistory } from '../lib/persist/storage'
import { configKey, describeConfig } from '../lib/test/config'
import { recentNoteStats, SMART_HISTORY } from '../lib/test/smart'
import { WeakNotes } from '../components/WeakNotes'

export const Route = createFileRoute('/history')({
  loader: ({ context }) => context.queryClient.ensureQueryData(historyQuery),
  component: HistoryPage,
})

const fmtDate = (t: number) =>
  new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function HistoryPage() {
  const { data: history } = useSuspenseQuery(historyQuery)
  const clear = useClearHistory()
  const pbs = [...personalBests(history).values()].sort((a, b) => b.date - a.date)
  // Progress is shown per group of comparable tests; default to the most recently played one.
  const [group, setGroup] = useState<string | null>(null)
  const selected = group ?? (history[0] ? configKey(history[0].config) : null)
  const inGroup = history.filter((r) => configKey(r.config) === selected)

  if (history.length === 0) {
    // First run: keep the page's frame and say what each part will hold.
    return (
      <div className="history" data-testid="history">
        <header className="page-head">
          <h1>History</h1>
          <p className="muted">No tests yet. Every finished test is saved here, in this browser.</p>
        </header>
        <section className="section">
          <h2>Personal bests</h2>
          <p className="empty-slot">Your best score for each kind of test: notes per minute, or % on time in rhythm mode.</p>
        </section>
        <section className="section">
          <h2>Weak notes</h2>
          <p className="empty-slot">The notes you miss or need the name for most, on a keyboard. Smart practice brings them up more often.</p>
        </section>
        <div className="actions">
          <Link to="/" className="button">
            Take a test
          </Link>
        </div>
      </div>
    )
  }
  const recent = recentNoteStats(history)
  return (
    <div className="history" data-testid="history">
      <header className="page-head">
        <h1>History</h1>
        <p className="muted">
          {history.length} {history.length === 1 ? 'test' : 'tests'}, the latest {fmtDate(history[0]!.date)}.
        </p>
      </header>

      <section className="section">
        <h2>Personal bests</h2>
        <dl className="strip pb-strip">
          {pbs.map((r) => (
            <div key={r.id} className="figure">
              <dt>{describeConfig(r.config)}</dt>
              <dd>
                <Link to="/results" search={{ id: r.id }}>
                  {Math.round(pbScore(r))}
                </Link>
                <span className="unit"> {pbUnit(r)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Progress</h2>
          <select aria-label="test group" value={selected ?? ''} onChange={(e) => setGroup(e.target.value)}>
            {pbs.map((r) => (
              <option key={configKey(r.config)} value={configKey(r.config)}>
                {describeConfig(r.config)}
              </option>
            ))}
          </select>
        </div>
        {inGroup.length < 2 ? (
          <p className="muted">Play this test a couple more times to see a trend.</p>
        ) : (
          <ProgressChart results={inGroup} />
        )}
      </section>

      <section className="section">
        <h2>
          Weak notes in your last{' '}
          {Math.min(history.length, SMART_HISTORY) === 1 ? 'test' : `${Math.min(history.length, SMART_HISTORY)} tests`}
        </h2>
        <p className="muted">Smart practice brings these up more often. A name shown after a pause counts as half a miss.</p>
        <WeakNotes stats={recent} testId="history-weak-notes" />
      </section>

      <section className="section">
        <h2>Recent tests</h2>
        <table className="table">
          <thead>
            <tr>
              <th>test</th>
              <th className="num">score</th>
              <th className="num">raw</th>
              <th className="num">accuracy</th>
              <th className="num">errors</th>
              <th className="num">date</th>
            </tr>
          </thead>
          <tbody>
            {history.slice(0, 100).map((r) => (
              <tr key={r.id}>
                <td>
                  <Link to="/results" search={{ id: r.id }}>
                    {describeConfig(r.config)}
                  </Link>
                </td>
                <td className="num">
                  {Math.round(pbScore(r))}
                  <span className="unit"> {pbUnit(r)}</span>
                </td>
                <td className="num">{Math.round(r.rawNpm)}</td>
                <td className="num">{Math.round(r.accuracy)}%</td>
                <td className="num">{r.errors}</td>
                <td className="num muted">{fmtDate(r.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          type="button"
          className="link-button danger"
          onClick={() => confirm(`Delete all ${history.length} saved results? This can't be undone.`) && clear.mutate()}
        >
          Clear history
        </button>
      </section>
    </div>
  )
}
