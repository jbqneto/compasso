import { createSong, type InstrumentId, type Note, type Song } from './music'
import { parseNotation, writeNotation } from './notation'

/** Formato do arquivo .json e também dos argumentos do agente. */
export interface SongFile {
  titulo: string
  bpm: number
  tempos_por_compasso?: number
  partes: { instrumento: InstrumentId; notas: string }[]
}

/** O navegador não valida os argumentos do agente, então tudo é conferido aqui. */
export function readParts(partes: unknown): Note[] {
  if (!Array.isArray(partes) || !partes.length) throw new Error('Envie "partes" com pelo menos um item.')
  const notes = partes.flatMap((parte) => {
    if (parte?.instrumento !== 'piano' && parte?.instrumento !== 'violao')
      throw new Error('"instrumento" precisa ser "piano" ou "violao".')
    if (typeof parte.notas !== 'string') throw new Error('"notas" precisa ser um texto, como "C4:1 D4:1 [Am]:2".')
    return parseNotation(parte.notas, parte.instrumento)
  })
  if (!notes.length) throw new Error('Nenhuma nota encontrada nas partes.')
  return notes
}

export function readSongFile(data: unknown): Song {
  const { titulo, bpm, tempos_por_compasso = 4, partes } = (data ?? {}) as Partial<SongFile>
  if (typeof titulo !== 'string') throw new Error('Falta o "titulo" da música.')
  return createSong(titulo, readParts(partes), bpm as number, tempos_por_compasso)
}

export function writeSongFile(song: Song): SongFile {
  const ids: InstrumentId[] = ['piano', 'violao']
  return {
    titulo: song.title,
    bpm: song.bpm,
    tempos_por_compasso: song.beatsPerBar,
    partes: ids
      .map((instrumento) => ({ instrumento, notas: writeNotation(song.notes.filter((n) => n.instrument === instrumento)) }))
      .filter((p) => p.notas),
  }
}
