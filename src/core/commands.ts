import { player } from './audio'
import { createSong, endOf, LIMITS, parseChord, type InstrumentId, type Note, type Song } from './music'
import { currentSong, getState, setSongs, setState } from './store'

/**
 * Tudo o que se pode fazer com uma música. A tela e o WebMCP usam estes mesmos
 * comandos; a validação mora só aqui.
 */
function checked(song: Song): Song {
  const title = song.title.trim().slice(0, 120)
  if (!title) throw new Error('A música precisa de um título.')
  if (!(song.bpm >= LIMITS.minBpm && song.bpm <= LIMITS.maxBpm))
    throw new Error(`O andamento (bpm) precisa ficar entre ${LIMITS.minBpm} e ${LIMITS.maxBpm}.`)
  if (!Number.isInteger(song.beatsPerBar) || song.beatsPerBar < 1 || song.beatsPerBar > 12)
    throw new Error('Os tempos por compasso precisam ser um inteiro de 1 a 12.')
  if (song.notes.length > LIMITS.notes) throw new Error(`A música passa do limite de ${LIMITS.notes} notas.`)
  if (endOf(song.notes) > LIMITS.beats) throw new Error(`A música passa do limite de ${LIMITS.beats} batidas.`)
  for (const n of song.notes) {
    if (!(n.start >= 0 && n.duration > 0 && Number.isInteger(n.pitch) && n.pitch >= LIMITS.minPitch && n.pitch <= LIMITS.maxPitch))
      throw new Error(`Nota inválida na batida ${n.start}: fora do alcance ou com quarto de tom.`)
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

/** Remove as notas que atendem ao filtro e devolve quantas saíram. */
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
  const songs = rest.length ? rest : [createSong('Minha primeira música')]
  setSongs(songs, songs[songs.length - 1].id)
}

/** Devolve false quando o navegador ainda espera um clique da pessoa para liberar o som. */
export async function playSong(from = 0) {
  const song = currentSong()
  if (!song.notes.length) throw new Error('A música ainda não tem notas.')
  return player.play(song, from)
}

export const stopSong = () => player.stop()
