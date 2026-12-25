import { AppError } from '../i18n/messages'

export type InstrumentId = 'piano' | 'guitar'
export type Notation = 'solfege' | 'letters'
/** The twelve pitch class names, from C to B, in the notation and language in use. */
export type NoteNames = readonly string[]

/** Time is always in beats; pitch is always a MIDI number (60 = middle C). */
export interface Note {
  id: string
  instrument: InstrumentId
  start: number
  duration: number
  /** In a chord, the lowest note (the bass). */
  pitch: number
  /** Chord symbol, like "Am" or "C/E". The instrument decides how to voice it. */
  chord?: string
  /** Finger that plays it, only in the lessons. */
  finger?: number
}

export interface Song {
  id: string
  title: string
  bpm: number
  beatsPerBar: number
  notes: Note[]
}

export const LIMITS = { notes: 4000, beats: 2000, minPitch: 21, maxPitch: 108, minBpm: 30, maxBpm: 240 }

const LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const LETTER_NAMES: NoteNames = LETTERS.map((l) => l.replace('#', '♯'))
const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const COLORS = ['#ff7a7a', '#ff7a7a', '#ffab5e', '#ffab5e', '#ffdf6b', '#7fe39a', '#7fe39a', '#5fd8e6', '#5fd8e6', '#93a5ff', '#93a5ff', '#dc95ff']

export const isBlack = (pitch: number) => LETTERS[pitch % 12].length > 1
export const colorOf = (pitch: number) => COLORS[pitch % 12]
export const letterName = (pitch: number) => LETTERS[pitch % 12] + (Math.floor(pitch / 12) - 1)
export const noteName = (pitch: number, names: NoteNames) => names[pitch % 12]

function pitchClass(name: string): number {
  const accidental = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0
  return (NATURAL[name[0]] + accidental + 12) % 12
}

export function parsePitch(name: string): number {
  const match = /^([A-G])([#b]?)(-?\d)$/.exec(name)
  if (!match) throw new AppError((m) => m.errors.note(name))
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0
  const pitch = (Number(match[3]) + 1) * 12 + NATURAL[match[1]] + accidental
  if (pitch < LIMITS.minPitch || pitch > LIMITS.maxPitch)
    throw new AppError((m) => m.errors.noteRange(name, letterName(LIMITS.minPitch), letterName(LIMITS.maxPitch)))
  return pitch
}

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '9': [0, 4, 7, 10, 2], add9: [0, 4, 7, 2],
  sus2: [0, 2, 7], sus4: [0, 5, 7], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], '5': [0, 7],
}

export interface Chord { root: number; bass: number; classes: number[] }

/** Pitch classes (0 to 11) of a chord symbol. */
export function parseChord(symbol: string): Chord {
  const match = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(symbol)
  const intervals = match && QUALITIES[match[2]]
  if (!match || !intervals)
    throw new AppError((m) => m.errors.chord(symbol))
  const root = pitchClass(match[1])
  return { root, bass: match[3] ? pitchClass(match[3]) : root, classes: intervals.map((i) => (root + i) % 12) }
}

export const chordName = (symbol: string, names: NoteNames) =>
  symbol.replace(/[A-G]/g, (l) => names[NATURAL[l]]).replace(/#/g, '♯')

export const newId = () => crypto.randomUUID()
export const endOf = (notes: Note[]) => notes.reduce((end, n) => Math.max(end, n.start + n.duration), 0)

export function createSong(title: string, notes: Note[] = [], bpm = 90, beatsPerBar = 4): Song {
  return { id: newId(), title, bpm, beatsPerBar, notes }
}
