import { AppError } from '../i18n/messages'
import { createSong, type InstrumentId, type Note, type Song } from './music'
import { parseNotation, writeNotation } from './notation'

/** Format of the .json file and also of the agent's arguments. */
export interface SongFile {
  title: string
  bpm: number
  beats_per_bar?: number
  parts: { instrument: InstrumentId; notes: string }[]
}

export const isInstrument = (value: unknown): value is InstrumentId => value === 'piano' || value === 'guitar'

/** The browser does not validate the agent's arguments, so everything is checked here. */
export function readParts(parts: unknown): Note[] {
  if (!Array.isArray(parts) || !parts.length) throw new AppError((m) => m.errors.parts)
  const notes = parts.flatMap((part) => {
    if (!isInstrument(part?.instrument)) throw new AppError((m) => m.errors.instrument)
    if (typeof part.notes !== 'string') throw new AppError((m) => m.errors.notes)
    return parseNotation(part.notes, part.instrument)
  })
  if (!notes.length) throw new AppError((m) => m.errors.noNotes)
  return notes
}

export function readSongFile(data: unknown): Song {
  const { title, bpm, beats_per_bar = 4, parts } = (data ?? {}) as Partial<SongFile>
  if (typeof title !== 'string') throw new AppError((m) => m.errors.missingTitle)
  return createSong(title, readParts(parts), bpm as number, beats_per_bar)
}

export function writeSongFile(song: Song): SongFile {
  const ids: InstrumentId[] = ['piano', 'guitar']
  return {
    title: song.title,
    bpm: song.bpm,
    beats_per_bar: song.beatsPerBar,
    parts: ids
      .map((instrument) => ({ instrument, notes: writeNotation(song.notes.filter((n) => n.instrument === instrument)) }))
      .filter((p) => p.notes),
  }
}
