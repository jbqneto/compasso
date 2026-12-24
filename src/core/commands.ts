import { AppError } from '../i18n/messages'
import { player } from './audio'
import { createSong, endOf, LIMITS, parseChord, type InstrumentId, type Note, type Song } from './music'
import { currentSong, getMessages, getState, setSongs, setState } from './store'

/**
 * Everything that can be done to a song. The screen and WebMCP use these same
 * commands; validation lives only here.
 */
function checked(song: Song): Song {
  const title = song.title.trim().slice(0, 120)
  if (!title) throw new AppError((m) => m.errors.emptyTitle)
  if (!(song.bpm >= LIMITS.minBpm && song.bpm <= LIMITS.maxBpm))
    throw new AppError((m) => m.errors.bpm(LIMITS.minBpm, LIMITS.maxBpm))
  if (!Number.isInteger(song.beatsPerBar) || song.beatsPerBar < 1 || song.beatsPerBar > 12)
    throw new AppError((m) => m.errors.meter)
  if (song.notes.length > LIMITS.notes) throw new AppError((m) => m.errors.tooManyNotes(LIMITS.notes))
  if (endOf(song.notes) > LIMITS.beats) throw new AppError((m) => m.errors.tooLong(LIMITS.beats))
  for (const n of song.notes) {
    if (!(n.start >= 0 && n.duration > 0 && Number.isInteger(n.pitch) && n.pitch >= LIMITS.minPitch && n.pitch <= LIMITS.maxPitch))
      throw new AppError((m) => m.errors.badNote(n.start))
    if (n.chord) parseChord(n.chord)
  }
  return { ...song, title, notes: song.notes.toSorted((a, b) => a.start - b.start || a.pitch - b.pitch) }
}

export function addSong(song: Song) {
  const added = checked(song)
  player.stop()
  setSongs([...getState().songs, added], added.id)
  return added
}

export function changeSong(patch: Partial<Omit<Song, 'id'>>) {
  const changed = checked({ ...currentSong(), ...patch })
  setSongs(getState().songs.map((s) => (s.id === changed.id ? changed : s)))
  return changed
}

export const addNotes = (notes: Note[]) => changeSong({ notes: [...currentSong().notes, ...notes] })

export const changeNote = (id: string, patch: Partial<Note>) =>
  changeSong({ notes: currentSong().notes.map((n) => (n.id === id ? { ...n, ...patch } : n)) })

/** Removes the notes that match and returns how many were removed. */
export function removeNotes(match: (note: Note) => boolean) {
  const before = currentSong().notes
  const notes = before.filter((n) => !match(n))
  if (notes.length < before.length) changeSong({ notes })
  return before.length - notes.length
}

export const moveToInstrument = (instrument: InstrumentId) => {
  setState({ instrument })
  return changeSong({ notes: currentSong().notes.map((n) => ({ ...n, instrument })) })
}

export function selectSong(id: string) {
  player.stop()
  setState({ currentId: id })
}

export function removeSong() {
  player.stop()
  const rest = getState().songs.filter((s) => s.id !== currentSong().id)
  const songs = rest.length ? rest : [createSong(getMessages().firstSong)]
  setSongs(songs, songs[songs.length - 1].id)
}

/** Returns false when the browser is still waiting for a click before allowing sound. */
export async function playSong(from = 0) {
  const song = currentSong()
  if (!song.notes.length) throw new AppError((m) => m.errors.emptySong)
  return player.play(song, from)
}

export const stopSong = () => player.stop()
