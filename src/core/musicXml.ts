import { createSong, LIMITS, newId, parseChord, type InstrumentId, type Note, type Song } from './music'

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const KINDS: Record<string, string> = {
  major: '', minor: 'm', dominant: '7', 'minor-seventh': 'm7', 'major-seventh': 'maj7', 'major-sixth': '6', 'minor-sixth': 'm6',
  'dominant-ninth': '9', 'suspended-second': 'sus2', 'suspended-fourth': 'sus4', diminished: 'dim', 'diminished-seventh': 'dim7',
  'half-diminished': 'm7b5', augmented: 'aug', power: '5',
}

const num = (el: Element, selector: string, fallback = 0) => Number(el.querySelector(selector)?.textContent ?? fallback)
const accidental = (alter: number) => (alter > 0 ? '#' : alter < 0 ? 'b' : '')

/** shortcut: repetições (ritornelos) tocam uma vez só; expandir quando uma partitura real precisar. */
export function readMusicXml(xml: string, instrument: InstrumentId): Song {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror') || !doc.querySelector('score-partwise'))
    throw new Error('Este arquivo não é um MusicXML válido (score-partwise).')

  const notes: Note[] = []
  let bpm = 0
  let beatsPerBar = 0

  for (const part of doc.querySelectorAll('part')) {
    let divisions = 1
    let cursor = 0
    let lastStart = 0
    const ties = new Map<number, Note>()
    const chords: Note[] = []

    for (const measure of part.querySelectorAll('measure')) {
      let measureEnd = cursor
      for (const el of measure.children) {
        const duration = num(el, 'duration') / divisions
        if (el.tagName === 'attributes') {
          divisions = num(el, 'divisions', divisions) || divisions
          if (!beatsPerBar && el.querySelector('beats')) beatsPerBar = Math.round((num(el, 'beats') * 4) / num(el, 'beat-type', 4))
        } else if (el.tagName === 'direction' || el.tagName === 'sound') {
          const sound = el.tagName === 'sound' ? el : el.querySelector('sound[tempo]')
          bpm ||= Number(sound?.getAttribute('tempo') ?? 0)
        } else if (el.tagName === 'backup') {
          cursor -= duration
        } else if (el.tagName === 'forward') {
          cursor += duration
        } else if (el.tagName === 'harmony') {
          const chord = readHarmony(el)
          if (chord) chords.push({ id: newId(), instrument, start: cursor, duration: 0, chord, pitch: 48 + parseChord(chord).bass })
        } else if (el.tagName === 'note' && !el.querySelector('grace')) {
          const start = el.querySelector('chord') ? lastStart : cursor
          const step = el.querySelector('pitch > step')?.textContent
          if (step) {
            const pitch = (num(el, 'pitch > octave') + 1) * 12 + SEMITONES[step] + num(el, 'pitch > alter')
            const tied = el.querySelector('tie[type="stop"]') && ties.get(pitch)
            const note = tied || { id: newId(), instrument, start, duration: 0, pitch }
            note.duration += duration
            if (!tied) notes.push(note)
            if (el.querySelector('tie[type="start"]')) ties.set(pitch, note)
            else ties.delete(pitch)
          }
          lastStart = start
          cursor = Math.max(cursor, start + duration)
        }
        measureEnd = Math.max(measureEnd, cursor)
      }
      cursor = measureEnd
    }
    chords.forEach((c, i) => (c.duration = (chords[i + 1]?.start ?? cursor) - c.start))
    notes.push(...chords)
  }

  const playable = notes.filter((n) => n.duration > 0 && n.pitch >= LIMITS.minPitch && n.pitch <= LIMITS.maxPitch)
  if (!playable.length) throw new Error('Não encontrei notas neste arquivo.')
  const title = doc.querySelector('work-title, movement-title')?.textContent?.trim() || 'Partitura importada'
  const tempo = Math.min(LIMITS.maxBpm, Math.max(LIMITS.minBpm, Math.round(bpm || 90)))
  return createSong(title, playable, tempo, Math.max(1, beatsPerBar || 4))
}

function readHarmony(el: Element): string | null {
  const root = el.querySelector('root-step')?.textContent
  const kind = KINDS[el.querySelector('kind')?.textContent ?? '']
  if (!root || kind === undefined) return null
  const bass = el.querySelector('bass-step')?.textContent
  return root + accidental(num(el, 'root-alter')) + kind + (bass ? `/${bass}${accidental(num(el, 'bass-alter'))}` : '')
}
