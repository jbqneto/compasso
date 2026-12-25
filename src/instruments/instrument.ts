import type { ComponentType } from 'react'
import type { InstrumentId, Note, NoteNames } from '../core/music'

/** What the person played: a single note or a chord symbol. */
export interface Press {
  pitch: number
  chord?: string
  /** How hard it was played, from 0 to 1. */
  velocity?: number
}

export type Mark = 'target' | 'correct' | 'wrong'

export interface SurfaceProps {
  names: NoteNames
  onPlay: (press: Press) => void
  onRelease: (press: Press) => void
  /** Sustain pedal, on the instruments that have one. */
  onPedal?: (down: boolean) => void
  /** Pitches sounding now during playback. */
  sounding?: ReadonlySet<number>
  mark?: { press: Press; kind: Mark }
  /** Pitch of the first computer key, on the instruments whose keys can slide. */
  first?: number
}

export interface Lane {
  id: string
  code: string
  keyLabel: string
  pitch: number
  chord?: string
  /** Where the lane is and how wide, as fractions of the road. */
  left: number
  width: number
}

/** A note placed on the highway. `fret` is set for fretted guitar notes. */
export interface LaneNote { lane: string; note: Note; pitches: number[]; fret?: number }

/** Every instrument implements this; the rest of the app does not know which one is in use. */
export interface Instrument {
  id: InstrumentId
  /** Look of the highway: notes falling onto a keyboard, or coming down a neck. */
  road: 'keys' | 'strings'
  /** Seconds the sound takes to fade after release. */
  release: number
  /** Seconds between one chord note and the next. */
  strum: number
  /** Notes recorded in `public/sounds/<id>`; the others come from the nearest one. */
  recordings: string[]
  /** Fallback sound, for when the recordings do not load. */
  synthesize(pitch: number, sampleRate: number): Float32Array<ArrayBuffer>
  /** Pitches that sound when playing this note or chord, lowest to highest. */
  voicing(press: Press): number[]
  /** Spreads the notes over lanes playable on the computer keyboard. */
  arrange(notes: Note[]): { lanes: Lane[]; placed: LaneNote[] }
  Surface: ComponentType<SurfaceProps>
}
