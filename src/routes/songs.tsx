import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { midiToName } from '../lib/music/notes'
import { songBestsQuery, songsQuery, useDeleteSong, useImportSong } from '../lib/persist/songs'
import { songFromMidi, type Song } from '../lib/songs/song'

export const Route = createFileRoute('/songs')({
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(songsQuery), context.queryClient.ensureQueryData(songBestsQuery)]),
  component: SongsPage,
})

const minutes = (song: Song) => {
  const end = Math.max(...song.notes.map((n) => n.time + n.duration))
  return `${Math.floor(end / 60)}:${String(Math.round(end % 60)).padStart(2, '0')}`
}

function SongsPage() {
  const { data: songs } = useSuspenseQuery(songsQuery)
  const { data: bests } = useSuspenseQuery(songBestsQuery)
  const importSong = useImportSong()
  const deleteSong = useDeleteSong()
  const fileRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      const song = songFromMidi(await file.arrayBuffer(), file.name)
      await importSong.mutateAsync(song)
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === 'QuotaExceededError'
          ? 'Not enough browser storage for this song. Delete an imported song and try again.'
          : `Couldn't read ${file.name}: ${e instanceof Error ? e.message : String(e)}`,
      )
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  const best = (id: string) => {
    const scores = Object.entries(bests)
      .filter(([k]) => k.startsWith(`${id}:`))
      .map(([, v]) => v)
    return scores.length ? Math.max(...scores) : null
  }

  return (
    <div className="songs" data-testid="songs">
      <header className="page-head">
        <h1>Songs</h1>
        <p className="muted">
          Notes fall onto the keys and scroll on the staff above. With <em>wait for me</em> the song stops until you press the
          right keys; with <em>keep time</em> it plays on. Import any MIDI file to play your own pieces.
        </p>
      </header>

      <div className="import">
        <input
          ref={fileRef}
          type="file"
          accept=".mid,.midi,audio/midi"
          aria-label="MIDI file"
          data-testid="midi-file"
          hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <button type="button" className="button" onClick={() => fileRef.current?.click()}>
          import a MIDI file
        </button>
        <span className="muted import-note">Stored in this browser. Two-track files play as right and left hand.</span>
      </div>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}

      <table className="song-list">
        <thead>
          <tr>
            <th>song</th>
            <th className="num">notes</th>
            <th className="num">range</th>
            <th className="num">length</th>
            <th className="num">best</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {songs.map((song) => {
            const pitches = song.notes.map((n) => n.midi)
            const b = best(song.id)
            return (
              <tr key={song.id} data-testid={`song-${song.id}`}>
                <td>
                  <div className="song-cell">
                    <Link to="/play" search={{ song: song.id }} className="song-title">
                      {song.title}
                    </Link>
                    <small className="muted">{song.by}</small>
                  </div>
                </td>
                <td className="num">{song.notes.length}</td>
                <td className="num">
                  {midiToName(Math.min(...pitches))}–{midiToName(Math.max(...pitches))}
                </td>
                <td className="num">{minutes(song)}</td>
                <td className="num">{b === null ? '–' : `${b}%`}</td>
                <td>
                  {!song.builtin && (
                    <button type="button" className="link-button" onClick={() => deleteSong.mutate(song.id)}>
                      delete
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
