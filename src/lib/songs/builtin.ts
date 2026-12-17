/**
 * Public-domain pieces that come with the app. Melodies as written; left hands are simplified
 * where noted, to keep them readable for a beginner.
 */
import { barsOfVoice, parseVoice, type Song } from './song'

function piece(id: string, title: string, by: string, bpm: number, right: string, left: string): Song {
  const notes = [...parseVoice(right, 'right', bpm), ...parseVoice(left, 'left', bpm)].sort(
    (a, b) => a.time - b.time || a.midi - b.midi,
  )
  return { id, title, by, builtin: true, notes, bars: barsOfVoice(right, bpm) }
}

export const BUILTIN_SONGS: Song[] = [
  piece(
    'twinkle',
    'Twinkle, Twinkle, Little Star',
    'Traditional · simple left hand',
    90,
    `C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2 |
     G4 G4 F4 F4 | E4 E4 D4:2 | G4 G4 F4 F4 | E4 E4 D4:2 |
     C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2`,
    `C3:4 | F3:2 C3:2 | F3:2 C3:2 | G2:2 C3:2 |
     C3:2 F3:2 | C3:2 G2:2 | C3:2 F3:2 | C3:2 G2:2 |
     C3:4 | F3:2 C3:2 | F3:2 C3:2 | G2:2 C3:2`,
  ),
  piece(
    'ode-to-joy',
    'Ode to Joy',
    'Beethoven · simple left hand',
    100,
    `E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2 |
     E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2 |
     D4 D4 E4 C4 | D4 E4:0.5 F4:0.5 E4 C4 | D4 E4:0.5 F4:0.5 E4 D4 | C4 D4 G3:2 |
     E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2`,
    `C3:4 | G2:4 | C3:4 | G2:4 |
     C3:4 | G2:4 | C3:4 | G2:2 C3:2 |
     G2:4 | G2:2 C3:2 | G2:2 C3:2 | C3:2 G2:2 |
     C3:4 | G2:4 | C3:4 | G2:2 C3:2`,
  ),
  piece(
    'minuet-in-g',
    'Minuet in G',
    'Petzold · simplified left hand',
    110,
    `D5 G4:0.5 A4:0.5 B4:0.5 C5:0.5 | D5 G4 G4 | E5 C5:0.5 D5:0.5 E5:0.5 F#5:0.5 | G5 G4 G4 |
     C5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 | B4 C5:0.5 B4:0.5 A4:0.5 G4:0.5 | F#4 G4:0.5 A4:0.5 B4:0.5 G4:0.5 | A4:3 |
     D5 G4:0.5 A4:0.5 B4:0.5 C5:0.5 | D5 G4 G4 | E5 C5:0.5 D5:0.5 E5:0.5 F#5:0.5 | G5 G4 G4 |
     C5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 | B4 C5:0.5 B4:0.5 A4:0.5 G4:0.5 | A4 B4:0.5 A4:0.5 G4:0.5 F#4:0.5 | G4:3`,
    `G3:2 A3 | B3:3 | C4:3 | B3:3 |
     A3:3 | G3:3 | D3:3 | D3:3 |
     G3:2 A3 | B3:3 | C4:3 | B3:3 |
     A3:3 | G3:3 | D3:3 | G2:3`,
  ),
  piece(
    'fur-elise',
    'Für Elise (opening)',
    'Beethoven',
    100, // one beat = an eighth note
    `E5:0.5 D#5:0.5 |
     E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 | A4:1.5 C4:0.5 E4:0.5 A4:0.5 | B4:1.5 E4:0.5 G#4:0.5 B4:0.5 | C5:1.5 E4:0.5 E5:0.5 D#5:0.5 |
     E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 | A4:1.5 C4:0.5 E4:0.5 A4:0.5 | B4:1.5 E4:0.5 C5:0.5 B4:0.5 | A4:3`,
    `r:1 |
     r:3 | A2:0.5 E3:0.5 A3:0.5 r:1.5 | E2:0.5 E3:0.5 G#3:0.5 r:1.5 | A2:0.5 E3:0.5 A3:0.5 r:1.5 |
     r:3 | A2:0.5 E3:0.5 A3:0.5 r:1.5 | E2:0.5 E3:0.5 G#3:0.5 r:1.5 | A2:0.5 E3:0.5 A3:0.5`,
  ),
]
