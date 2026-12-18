export type NoteSource = 'midi' | 'keyboard' | 'screen'
export type NoteListener = (midi: number, source: NoteSource, time: number) => void

const listeners = new Set<NoteListener>()

export function emitNote(midi: number, source: NoteSource, time = performance.now()): void {
  for (const l of listeners) l(midi, source, time)
}

export function onNote(listener: NoteListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
