export type InstrumentId = 'piano' | 'violao'
export type Notation = 'do' | 'c'

/** Tempo sempre em batidas; altura sempre em número MIDI (60 = Dó central). */
export interface Note {
  id: string
  instrument: InstrumentId
  start: number
  duration: number
  /** Num acorde, é a nota mais grave (o baixo). */
  pitch: number
  /** Cifra, como "Am" ou "C/E". O instrumento decide como montá-la. */
  chord?: string
}

export interface Song {
  id: string
  title: string
  bpm: number
  beatsPerBar: number
  notes: Note[]
}

export const LIMITS = { notes: 4000, beats: 2000, minPitch: 28, maxPitch: 96, minBpm: 30, maxBpm: 240 }

const LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const SOLFEGE = ['Dó', 'Dó♯', 'Ré', 'Ré♯', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Sol♯', 'Lá', 'Lá♯', 'Si']
const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const COLORS = ['#ff7a7a', '#ff7a7a', '#ffab5e', '#ffab5e', '#ffdf6b', '#7fe39a', '#7fe39a', '#5fd8e6', '#5fd8e6', '#93a5ff', '#93a5ff', '#dc95ff']

export const isBlack = (pitch: number) => LETTERS[pitch % 12].length > 1
export const colorOf = (pitch: number) => COLORS[pitch % 12]
export const letterName = (pitch: number) => LETTERS[pitch % 12] + (Math.floor(pitch / 12) - 1)
export const noteName = (pitch: number, notation: Notation) =>
  notation === 'do' ? SOLFEGE[pitch % 12] : LETTERS[pitch % 12].replace('#', '♯')

function pitchClass(name: string): number {
  const accidental = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0
  return (NATURAL[name[0]] + accidental + 12) % 12
}

export function parsePitch(name: string): number {
  const match = /^([A-G])([#b]?)(-?\d)$/.exec(name)
  if (!match) throw new Error(`Nota inválida: "${name}". Use letra e oitava, como C4, F#3 ou Bb4.`)
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0
  const pitch = (Number(match[3]) + 1) * 12 + NATURAL[match[1]] + accidental
  if (pitch < LIMITS.minPitch || pitch > LIMITS.maxPitch)
    throw new Error(`Nota fora do alcance: "${name}". Use de ${letterName(LIMITS.minPitch)} a ${letterName(LIMITS.maxPitch)}.`)
  return pitch
}

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '9': [0, 4, 7, 10, 2], add9: [0, 4, 7, 2],
  sus2: [0, 2, 7], sus4: [0, 5, 7], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], '5': [0, 7],
}

export interface Chord { root: number; bass: number; classes: number[] }

/** Classes de altura (0 a 11) de uma cifra. */
export function parseChord(symbol: string): Chord {
  const match = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(symbol)
  const intervals = match && QUALITIES[match[2]]
  if (!match || !intervals)
    throw new Error(`Acorde inválido: "${symbol}". Exemplos: C, Am, G7, Dm7, Fmaj7, C/E.`)
  const root = pitchClass(match[1])
  return { root, bass: match[3] ? pitchClass(match[3]) : root, classes: intervals.map((i) => (root + i) % 12) }
}

export const chordName = (symbol: string, notation: Notation) =>
  notation === 'c' ? symbol : symbol.replace(/[A-G]/g, (l) => SOLFEGE[NATURAL[l]]).replace(/#/g, '♯')

export const newId = () => crypto.randomUUID()
export const endOf = (notes: Note[]) => notes.reduce((end, n) => Math.max(end, n.start + n.duration), 0)

export function createSong(title: string, notes: Note[] = [], bpm = 90, beatsPerBar = 4): Song {
  return { id: newId(), title, bpm, beatsPerBar, notes }
}
