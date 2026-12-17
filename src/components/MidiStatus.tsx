import { useSelector } from '@tanstack/react-store'
import { isCasio, midiStore } from '../input/midi'

export function MidiStatus() {
  const { status, inputs } = useSelector(midiStore, (s) => ({ status: s.status, inputs: s.inputs }), {
    compare: (a, b) => a.status === b.status && a.inputs === b.inputs,
  })
  let label: string
  let tone: 'ok' | 'warn' | 'off'
  let title: string
  if (status === 'unsupported') {
    label = 'no web midi'
    tone = 'off'
    title = 'This browser has no Web MIDI. Use Chrome or Edge on desktop, or play with the computer keyboard.'
  } else if (status === 'denied') {
    label = 'midi blocked'
    tone = 'off'
    title = 'MIDI access was denied. Allow it in the site settings (lock icon in the address bar) and reload.'
  } else if (status === 'pending') {
    label = 'midi…'
    tone = 'warn'
    title = 'Waiting for MIDI permission'
  } else if (inputs.length === 0) {
    label = 'no device'
    tone = 'warn'
    title = 'No MIDI keyboard found. Plug it in with a USB data cable (not a charging-only cable); it is picked up automatically.'
  } else {
    const preferred = inputs.find(isCasio) ?? inputs[0]!
    label = inputs.length > 1 ? `${preferred.name} +${inputs.length - 1}` : preferred.name
    tone = 'ok'
    title = `Listening to: ${inputs.map((i) => i.name).join(', ')}`
  }
  return (
    <span className={`midi-status ${tone}`} title={title} data-testid="midi-status">
      <span className="dot" />
      <span className="midi-label">{label}</span>
    </span>
  )
}
