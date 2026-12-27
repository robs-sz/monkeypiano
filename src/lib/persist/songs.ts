import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { BUILTIN_SONGS } from '../songs/builtin'
import { chordsToFreeLeftHand, type Song } from '../songs/song'

const SONGS_KEY = 'monkeypiano:songs:v1'
const BEST_KEY = 'monkeypiano:song-best:v1'
const START_KEY = 'monkeypiano:song-start:v1'

export type SongBests = Record<string, number>
export const bestKey = (songId: string, mode: string, hands: string) => `${songId}:${mode}:${hands}`
export const sectionBestKey = (songKey: string, size: number, section: number) => `section:${songKey}:${size}:${section}`

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

const importedSongs = () => read<Song[]>(SONGS_KEY, [])

export const songsQuery = queryOptions({
  queryKey: ['songs'],
  queryFn: async (): Promise<Song[]> => [
    ...BUILTIN_SONGS,
    ...importedSongs().map((s) => ({ ...s, notes: chordsToFreeLeftHand(s.notes) })),
  ],
  staleTime: Infinity,
})

export const songBestsQuery = queryOptions({
  queryKey: ['song-bests'],
  queryFn: async () => read<SongBests>(BEST_KEY, {}),
  staleTime: Infinity,
})

export function useImportSong() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (song: Song) => {
      localStorage.setItem(SONGS_KEY, JSON.stringify([...importedSongs(), song]))
      return song
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: songsQuery.queryKey }),
  })
}

export function useDeleteSong() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      localStorage.setItem(SONGS_KEY, JSON.stringify(importedSongs().filter((s) => s.id !== id)))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: songsQuery.queryKey }),
  })
}

export function useSaveSongBest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ key, accuracy }: { key: string; accuracy: number }) => {
      const bests = read<SongBests>(BEST_KEY, {})
      if ((bests[key] ?? -1) >= accuracy) return { bests, improved: false }
      const next = { ...bests, [key]: accuracy }
      localStorage.setItem(BEST_KEY, JSON.stringify(next))
      return { bests: next, improved: true }
    },
    onSuccess: ({ bests }) => qc.setQueryData(songBestsQuery.queryKey, bests),
  })
}

export type SongStarts = Record<string, number>

export const songStartsQuery = queryOptions({
  queryKey: ['song-starts'],
  queryFn: async () => read<SongStarts>(START_KEY, {}),
  staleTime: Infinity,
})

export function useSetSongStart() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, start }: { id: string; start: number }) => {
      const { [id]: _, ...rest } = read<SongStarts>(START_KEY, {})
      const next = start > 0 ? { ...rest, [id]: start } : rest
      localStorage.setItem(START_KEY, JSON.stringify(next))
      return next
    },
    onSuccess: (starts) => qc.setQueryData(songStartsQuery.queryKey, starts),
  })
}
