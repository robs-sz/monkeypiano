import type { QueryClient } from '@tanstack/react-query'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { MidiStatus } from '../components/MidiStatus'
import { initMidi, setKeyShift } from '../input/midi'
import { prefsQuery, THEMES, useSavePrefs } from '../lib/persist/storage'
import { setMiddleCOctave } from '../lib/music/notes'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: ({ context }) => context.queryClient.ensureQueryData(prefsQuery),
  component: Root,
})

function Root() {
  const { data: prefs } = useSuspenseQuery(prefsQuery)
  // Before children render, so every note name below uses the chosen naming.
  setMiddleCOctave(prefs.middleC)
  setKeyShift(prefs.keyShift)
  const savePrefs = useSavePrefs()
  // Tab / Enter restart only where something plays: the test and a song.
  const path = useRouterState({ select: (s) => s.location.pathname })
  const restartKeys = path === '/' || path === '/play'

  useEffect(() => {
    void initMidi()
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme
  }, [prefs.theme])

  const cycleTheme = () => {
    const i = THEMES.findIndex((t) => t.id === prefs.theme)
    savePrefs.mutate({ theme: THEMES[(i + 1) % THEMES.length]!.id })
  }

  return (
    <div className="app">
      <header className="header">
        <Link to="/" className="logo" aria-label="monkeypiano home">
          <span className="logo-mark">𝄞</span>
          monkey<span className="accent">piano</span>
        </Link>
        <nav className="nav">
          <Link to="/" activeOptions={{ exact: true, includeSearch: false }} title="test">
            test
          </Link>
          <Link to="/songs" title="songs">
            songs
          </Link>
          <Link to="/history" title="history">
            history
          </Link>
          <Link to="/settings" title="settings">
            settings
          </Link>
        </nav>
        {/* Page actions next to the MIDI status: the song player puts its listen button here. */}
        <div className="header-slot" id="header-slot" />
        <MidiStatus />
      </header>
      <main className="main">
        <Outlet />
      </main>
      <footer className="footer">
        <span>
          {restartKeys && (
            <>
              <kbd>tab</kbd> / <kbd>enter</kbd> restart
            </>
          )}
        </span>
        <span className="footer-links">
          <a href="https://monkeytype.com" target="_blank" rel="noreferrer">
            inspired by monkeytype
          </a>
          <a href="https://github.com/robs-sz/monkeypiano" target="_blank" rel="noreferrer">
            source
          </a>
          <button type="button" className="link-button" onClick={cycleTheme} data-testid="theme-toggle">
            theme: {prefs.theme}
          </button>
        </span>
      </footer>
    </div>
  )
}
