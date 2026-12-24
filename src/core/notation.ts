import { letterName, LIMITS, newId, parseChord, parsePitch, type InstrumentId, type Note } from './music'

/**
 * Notação em texto usada pelas lições, pelos arquivos e pelo agente:
 *   C4:1.5      nota e duração em batidas (sem duração = 1)
 *   C4+E4+G4:2  notas juntas
 *   [Am]:4      acorde por cifra
 *   -:1         pausa
 *   @16         pula para a batida 16
 *   |           barra de compasso, só para leitura
 */
export function parseNotation(text: string, instrument: InstrumentId): Note[] {
  const notes: Note[] = []
  let cursor = 0
  const readToken = (token: string) => {
    if (token[0] === '@') {
      cursor = readNumber(token.slice(1), 0, LIMITS.beats)
      return
    }
    const [body, length, extra] = token.split(':')
    if (extra !== undefined) throw new Error('Use só um ":" por nota.')
    const duration = length === undefined ? 1 : readNumber(length, 0.05, 64)
    const base = { instrument, start: cursor, duration }
    if (body[0] === '[' && body.at(-1) === ']') {
      const chord = body.slice(1, -1)
      notes.push({ ...base, id: newId(), chord, pitch: 48 + parseChord(chord).bass })
    } else if (body !== '-') {
      for (const name of body.split('+')) notes.push({ ...base, id: newId(), pitch: parsePitch(name) })
    }
    cursor += duration
  }
  text.split(/\s+/).filter((t) => t && t !== '|').forEach((token, index) => {
    try {
      readToken(token)
    } catch (error) {
      throw new Error(`Item ${index + 1} ("${token}"), na batida ${round(cursor)}: ${(error as Error).message}`)
    }
  })
  return notes
}

function readNumber(text: string, min: number, max: number): number {
  const value = text === '' ? NaN : Number(text)
  if (!(value >= min && value <= max)) throw new Error(`Número inválido: use de ${min} a ${max}.`)
  return value
}

export function writeNotation(notes: Note[]): string {
  const groups = new Map<string, Note[]>()
  for (const note of notes.toSorted((a, b) => a.start - b.start || a.pitch - b.pitch)) {
    const key = note.chord ? note.id : `${note.start}/${note.duration}`
    groups.set(key, [...(groups.get(key) ?? []), note])
  }
  let cursor = 0
  const tokens: string[] = []
  for (const group of groups.values()) {
    const { start, duration, chord } = group[0]
    if (Math.abs(start - cursor) > 1e-6) tokens.push(`@${round(start)}`)
    tokens.push(`${chord ? `[${chord}]` : group.map((n) => letterName(n.pitch)).join('+')}:${round(duration)}`)
    cursor = start + duration
  }
  return tokens.join(' ')
}

const round = (n: number) => Math.round(n * 1e4) / 1e4
