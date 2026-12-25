import { createSong, type InstrumentId, type Song } from '../core/music'
import { parseNotation } from '../core/notation'
import type { Messages } from '../i18n/messages'
import type { LevelId } from './levels'

export interface Lesson {
  /** Title, tip and song name live in the i18n messages, under this id. */
  id: keyof Messages['lessons']
  instrument: InstrumentId
  level: LevelId
  /** Notes or chords the lesson introduces, in the same notation as the songs. */
  teaches: string
  /** Finger of each note of the song, in order; 0 is an open string. Without it, on the guitar, the finger is the number of the fret. */
  fingers?: string
  song: { bpm: number; beatsPerBar?: number; notes: string; backing?: string }
}

const twice = (text: string) => `${text} ${text}`

/** Only public domain or traditional melodies, or our own exercises. */
export const lessons: Lesson[] = [
  {
    id: 'p1', instrument: 'piano', level: 'beginner',
    teaches: 'C4 D4 E4',
    fingers: '3212333 222 333 3212333322321',
    song: { bpm: 100, notes: 'E4 D4 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 E4 E4:2 E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4:4', backing: '[C]:8 [G]:4 [C]:4 [C]:8 [G]:4 [C]:4' },
  },
  {
    id: 'p2', instrument: 'piano', level: 'beginner',
    teaches: 'F4 G4',
    fingers: '334554321123322 334554321123211',
    song: { bpm: 110, notes: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:0.5 C4:2', backing: '[C]:4 [G]:4 [C]:4 [G]:4 [C]:4 [G]:4 [C]:4 [G]:2 [C]:2' },
  },
  {
    id: 'p3', instrument: 'piano', level: 'beginner',
    teaches: 'A4 G4',
    fingers: '1144554 4433221 5544332 5544332 1144554 4433221',
    song: { bpm: 105, notes: 'C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2 G4 G4 F4 F4 E4 E4 D4:2 G4 G4 F4 F4 E4 E4 D4:2 C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2', backing: '[C]:4 [F]:2 [C]:2 [F]:2 [C]:2 [G]:2 [C]:2 [C]:2 [F]:2 [C]:2 [G]:2 [C]:2 [F]:2 [C]:2 [G]:2 [C]:4 [F]:2 [C]:2 [F]:2 [C]:2 [G]:2 [C]:2' },
  },
  {
    id: 'p4', instrument: 'piano', level: 'intermediate',
    teaches: 'G4 A4 F4',
    fingers: `${twice('1231')} ${twice('345')} ${twice('454321')} ${twice('151')}`,
    song: { bpm: 110, notes: `${twice('C4 D4 E4 C4')} ${twice('E4 F4 G4:2')} ${twice('G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4')} ${twice('C4 G4 C4:2')}`, backing: twice(twice('[C]:4 [C]:4')) },
  },
  {
    id: 'p5', instrument: 'piano', level: 'intermediate',
    teaches: 'C4+E4+G4 F4+A4+C5 G4+B4+D5',
    fingers: '135'.repeat(16),
    song: { bpm: 90, notes: twice('C4+E4+G4:2 F4+A4+C5:2 G4+B4+D5:2 C4+E4+G4:2 A4+C5+E5:2 F4+A4+C5:2 G4+B4+D5:2 C4+E4+G4:2') },
  },
  {
    id: 'p6', instrument: 'piano', level: 'intermediate',
    teaches: 'F#4 D4 A4',
    fingers: '334554321123322 334554321123211',
    song: { bpm: 120, notes: 'F#4 F#4 G4 A4 A4 G4 F#4 E4 D4 D4 E4 F#4 F#4:1.5 E4:0.5 E4:2 F#4 F#4 G4 A4 A4 G4 F#4 E4 D4 D4 E4 F#4 E4:1.5 D4:0.5 D4:2', backing: '[D]:4 [A]:4 [D]:4 [A]:4 [D]:4 [A]:4 [D]:4 [A]:2 [D]:2' },
  },
  {
    id: 'p7', instrument: 'piano', level: 'advanced',
    teaches: 'E5 D#5 G#4',
    fingers: '545452431 1245 1245 1 545452431 1245 1543',
    song: { bpm: 60, beatsPerBar: 3, notes: 'E5:.25 D#5:.25 E5:.25 D#5:.25 E5:.25 B4:.25 D5:.25 C5:.25 A4:.5 -:.25 C4:.25 E4:.25 A4:.25 B4:.5 -:.25 E4:.25 G#4:.25 B4:.25 C5:.5 -:.25 E4:.25 E5:.25 D#5:.25 E5:.25 D#5:.25 E5:.25 B4:.25 D5:.25 C5:.25 A4:.5 -:.25 C4:.25 E4:.25 A4:.25 B4:.5 -:.25 E4:.25 C5:.25 B4:.25 A4:1' },
  },
  {
    id: 'p8', instrument: 'piano', level: 'advanced',
    teaches: 'C5+E5 B4+D5 A4+C5',
    fingers: '35 24 13 35 24 13 24 35 534231534231 4253 35',
    song: { bpm: 100, notes: 'C5+E5:2 B4+D5:2 A4+C5:2 G4+B4:2 F4+A4:2 E4+G4:2 F4+A4:2 G4+B4:2 E5 C5 D5 B4 C5 A4 B4 G4 A4 F4 G4 E4 A4 F4 B4 G4 C5+E5:4', backing: `${twice('[C]:2 [G]:2 [Am]:2 [Em]:2 [F]:2 [C]:2 [F]:2 [G]:2')} [C]:4` },
  },
  {
    id: 'p9', instrument: 'piano', level: 'advanced',
    teaches: 'C#4 D#4 G#4',
    fingers: '1313123131312 213131321313 1',
    song: { bpm: 110, notes: 'C4:.5 C#4:.5 D4:.5 D#4:.5 E4:.5 F4:.5 F#4:.5 G4:.5 G#4:.5 A4:.5 A#4:.5 B4:.5 C5:2 C5:.5 B4:.5 A#4:.5 A4:.5 G#4:.5 G4:.5 F#4:.5 F4:.5 E4:.5 D#4:.5 D4:.5 C#4:.5 C4:2' },
  },
  {
    id: 'g1', instrument: 'guitar', level: 'beginner',
    teaches: 'E2 A2 D3 G3 B3 E4',
    song: { bpm: 90, notes: `${twice('E2 G3 B3 E4')} ${twice('A2 G3 B3 E4')} ${twice('D3 G3 B3 E4')} E2 G3 B3 E4 E2:4` },
  },
  {
    id: 'g2', instrument: 'guitar', level: 'beginner',
    teaches: 'E4 F4 G4 D4 C4',
    song: { bpm: 105, notes: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:0.5 C4:2' },
  },
  {
    id: 'g3', instrument: 'guitar', level: 'beginner',
    teaches: '[Em] [Am]',
    song: { bpm: 90, notes: twice('[Em]:2 [Em]:2 [Am]:2 [Am]:2 [Em]:2 [Am]:2 [Em]:4') },
  },
  {
    id: 'g4', instrument: 'guitar', level: 'intermediate',
    teaches: '[G] [D] [Em] [C]',
    song: { bpm: 100, notes: twice('[G]:1 [G]:1 [G]:2 [D]:1 [D]:1 [D]:2 [Em]:1 [Em]:1 [Em]:2 [C]:1 [C]:1 [C]:2') },
  },
  {
    id: 'g5', instrument: 'guitar', level: 'intermediate',
    teaches: 'A2 E3 A3 C4 E4',
    fingers: '02310132 32010102 30000000 02000002 0',
    song: { bpm: 80, notes: 'A2:.5 E3:.5 A3:.5 C4:.5 E4:.5 C4:.5 A3:.5 E3:.5 C3:.5 E3:.5 G3:.5 C4:.5 E4:.5 C4:.5 G3:.5 E3:.5 G2:.5 D3:.5 G3:.5 B3:.5 E4:.5 B3:.5 G3:.5 D3:.5 E2:.5 E3:.5 G3:.5 B3:.5 E4:.5 B3:.5 G3:.5 E3:.5 A2:4' },
  },
  {
    id: 'g6', instrument: 'guitar', level: 'intermediate',
    teaches: 'C3 F3 G3 B3',
    song: { bpm: 100, notes: 'C3 D3 E3 F3 G3 A3 B3 C4 C4 B3 A3 G3 F3 E3 D3 C3 C3:.5 D3:.5 E3:.5 F3:.5 G3:.5 A3:.5 B3:.5 C4:.5 B3:.5 A3:.5 G3:.5 F3:.5 E3:.5 D3:.5 C3:2', backing: '[C]:4 [G]:4 [G]:4 [C]:4 [C]:4 [G]:3 [C]:2' },
  },
  {
    id: 'g7', instrument: 'guitar', level: 'advanced',
    teaches: '[F] [Bm]',
    song: { bpm: 105, notes: twice('[C]:1 [C]:1 [F]:2 [G]:1 [G]:1 [Bm]:2 [Em]:1 [Bm]:1 [C]:1 [F]:1 [G]:4') },
  },
  {
    id: 'g8', instrument: 'guitar', level: 'advanced',
    teaches: 'A3 C4 G#3',
    song: { bpm: 130, beatsPerBar: 3, notes: '@2 A3 C4:2 D4 E4:1.5 F4:.5 E4 D4:2 B3 G3:1.5 A3:.5 B3 C4:2 A3 A3:1.5 G#3:.5 A3 B3:2 G#3 E3:2', backing: '@3 [Am]:6 [G]:6 [Am]:6 [E]:5' },
  },
  {
    id: 'g9', instrument: 'guitar', level: 'advanced',
    teaches: '[Am] [F] [C] [G]',
    song: { bpm: 100, notes: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'].map((c) => `[${c}]:1 [${c}]:.5 [${c}]:1 [${c}]:.5 [${c}]:1`).join(' ') },
  },
]

export function lessonSong(lesson: Lesson, title: string): Song {
  const { bpm, beatsPerBar, notes, backing } = lesson.song
  const other = lesson.instrument === 'piano' ? 'guitar' : 'piano'
  const fingers = lesson.fingers?.replaceAll(' ', '')
  const own = parseNotation(notes, lesson.instrument).map((note, i) => (fingers ? { ...note, finger: Number(fingers[i]) } : note))
  return createSong(title, [...own, ...(backing ? parseNotation(backing, other) : [])], bpm, beatsPerBar)
}
