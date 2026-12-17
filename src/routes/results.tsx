import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { z } from 'zod'
import { ResultsChart } from '../components/ResultsChart'
import { TimingChart } from '../components/TimingChart'
import { WeakNotes } from '../components/WeakNotes'
import { midiToName } from '../lib/music/notes'
import { historyQuery, pbScore, pbUnit, personalBests } from '../lib/persist/storage'
import { configKey, DEFAULT_CONFIG, describeConfig, testTitle } from '../lib/test/config'
import { LEARN_MIN_SEEN, LEARN_TARGET } from '../lib/test/learn'
import { ON_TIME_MS } from '../lib/test/scoring'
import { configToSearch } from '../lib/test/search'

export const Route = createFileRoute('/results')({
  validateSearch: z.object({ id: z.string().optional().catch(undefined) }),
  loader: ({ context }) => context.queryClient.ensureQueryData(historyQuery),
  component: ResultsPage,
})

function ResultsPage() {
  const { id } = Route.useSearch()
  const { data: history } = useSuspenseQuery(historyQuery)
  const navigate = useNavigate()
  const result = (id ? history.find((r) => r.id === id) : history[0]) ?? null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' && e.key !== 'Enter') return
      e.preventDefault()
      void navigate({ to: '/', search: result ? configToSearch({ ...DEFAULT_CONFIG, ...result.config }) : {} })
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [navigate, result])

  if (!result) {
    return (
      <div className="empty">
        <h1>Results</h1>
        <p>
          No result to show yet. <Link to="/">Take a test</Link>.
        </p>
      </div>
    )
  }

  const config = { ...DEFAULT_CONFIG, ...result.config } // results saved before newer options existed
  const group = configKey(config)
  const sameKey = history.filter((r) => configKey({ ...DEFAULT_CONFIG, ...r.config }) === group)
  const best = personalBests(history).get(group)
  const isPb = sameKey.length > 1 && best?.id === result.id
  const timing = result.timing
  const unit = pbUnit(result)

  return (
    <div className="results" data-testid="results">
      <header className="page-head">
        <h1>{testTitle(config)}</h1>
        <p className="muted" data-testid="pb-line">
          {isPb
            ? `New personal best for ${describeConfig(config)}.`
            : best && sameKey.length > 1
              ? `Personal best for ${describeConfig(config)}: ${Math.round(pbScore(best))} ${unit}.`
              : `First result for ${describeConfig(config)}.`}{' '}
          {midiToName(config.low)}–{midiToName(config.high)}
          {config.accidentals ? ', with accidentals' : ''}
          {config.octave === 'any' ? ', any octave' : ''}
          {config.smart ? ', smart practice' : ''}.
        </p>
        {result.learn && (
          <p data-testid="learn-result">
            {result.learn.added !== null
              ? `New note: ${midiToName(result.learn.added)}. You're now learning ${result.learn.notes.length + 1} of ${result.learn.total}.`
              : result.learn.notes.length >= result.learn.total
                ? `You know all ${result.learn.total} notes in this range. Widen the range to learn more.`
                : config.names === 'always'
                  ? 'No new note: with names always shown, the test is not reading. Turn names off or to "on pause".'
                  : `No new note yet: read each of your ${result.learn.notes.length} notes at least ${LEARN_MIN_SEEN} times, ${Math.round(LEARN_TARGET * 100)}% right.`}
          </p>
        )}
      </header>

      <div className="results-top">
        <dl className="headline">
          {timing ? (
            <div className="figure lead">
              <dt>on time</dt>
              <dd data-testid="on-time">{Math.round(timing.onTimePct)}%</dd>
            </div>
          ) : (
            <div className="figure lead">
              <dt>notes per minute</dt>
              <dd data-testid="npm">{Math.round(result.npm)}</dd>
            </div>
          )}
          <div className="figure lead">
            <dt>accuracy</dt>
            <dd data-testid="accuracy">{Math.round(result.accuracy)}%</dd>
          </div>
        </dl>
        <div className="chart-wrap">
          {timing ? (
            <TimingChart offsets={timing.offsets} beatMs={60000 / config.bpm} />
          ) : (
            <ResultsChart data={result.perSecond} />
          )}
        </div>
      </div>

      <dl className="strip">
        {timing ? (
          <>
            <div className="figure">
              <dt>avg offset</dt>
              <dd title={`mean distance from the beat; on time = within ±${ON_TIME_MS} ms`}>
                {timing.meanAbsMs}
                <span className="unit"> ms</span>
              </dd>
            </div>
            <div className="figure">
              <dt>tendency</dt>
              <dd data-testid="bias">
                {Math.abs(timing.biasMs) < 15 ? 'steady' : timing.biasMs < 0 ? 'rushing' : 'dragging'}
                <span className="unit">
                  {' '}
                  {timing.biasMs > 0 ? '+' : ''}
                  {timing.biasMs} ms
                </span>
              </dd>
            </div>
            <div className="figure">
              <dt>hits</dt>
              <dd title="hits / misses">
                {timing.hits}/{timing.misses}
              </dd>
            </div>
          </>
        ) : (
          <>
            <div className="figure">
              <dt>raw</dt>
              <dd>
                {Math.round(result.rawNpm)}
                <span className="unit"> npm</span>
              </dd>
            </div>
            <div className="figure">
              <dt>correct</dt>
              <dd>{result.correct}</dd>
            </div>
            <div className="figure">
              <dt>errors</dt>
              <dd className={result.errors > 0 ? 'err' : undefined}>{result.errors}</dd>
            </div>
          </>
        )}
        <div className="figure">
          <dt>time</dt>
          <dd>
            {Math.round(result.durationSec)}
            <span className="unit"> s</span>
          </dd>
        </div>
      </dl>

      <section className="section">
        <h2>Weakest notes</h2>
        <WeakNotes stats={result.noteStats} testId="weak-notes" />
      </section>

      <div className="actions">
        <Link to="/" search={configToSearch(config)} className="button" data-testid="next-test">
          next test <kbd>tab</kbd>
        </Link>
      </div>
    </div>
  )
}
