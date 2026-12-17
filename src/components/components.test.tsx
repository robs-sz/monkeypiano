import { act, render, screen } from '@testing-library/react'
import { midiStore, type MidiState } from '../input/midi'
import { DEFAULT_CONFIG } from '../lib/test/config'
import { playTestNote, resetTest, testStore } from '../state/testStore'
import { LiveStats } from './LiveStats'
import { MidiStatus } from './MidiStatus'

const setMidi = (patch: Partial<MidiState>) => act(() => midiStore.setState((s) => ({ ...s, ...patch })))

describe('MidiStatus', () => {
  it('reflects the MIDI service state', () => {
    render(<MidiStatus />)
    setMidi({ status: 'unsupported', inputs: [] })
    expect(screen.getByTestId('midi-status')).toHaveTextContent('no web midi')
    expect(screen.getByTestId('midi-status')).toHaveAttribute('title', expect.stringContaining('Chrome or Edge'))

    setMidi({ status: 'ready', inputs: [] })
    expect(screen.getByTestId('midi-status')).toHaveTextContent('no device')
    expect(screen.getByTestId('midi-status')).toHaveAttribute('title', expect.stringContaining('USB data cable'))

    setMidi({
      status: 'ready',
      inputs: [
        { id: '1', name: 'IAC Bus', manufacturer: 'Apple' },
        { id: '2', name: 'CASIO USB-MIDI', manufacturer: 'CASIO' },
      ],
    })
    expect(screen.getByTestId('midi-status')).toHaveTextContent('CASIO USB-MIDI +1')
  })
})

describe('LiveStats', () => {
  it('shows count progress and errors from the store', () => {
    act(() => resetTest({ ...DEFAULT_CONFIG, mode: 'count', count: 25 }, 1))
    render(<LiveStats />)
    expect(screen.getByTestId('progress')).toHaveTextContent('0/25')
    const target = testStore.state.steps[0]!.notes[0]!.midi
    act(() => playTestNote(target === 60 ? 62 : 60, 0))
    act(() => playTestNote(target, 100))
    expect(screen.getByTestId('progress')).toHaveTextContent('1/25')
    expect(screen.getByTestId('live-stats')).toHaveTextContent('50%')
    expect(screen.getByTestId('live-stats')).toHaveTextContent('1 error')
  })
})
