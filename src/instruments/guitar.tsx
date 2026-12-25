import { useRef, useState } from 'react'
import { chordName, colorOf, noteName, parseChord, type Note } from '../core/music'
import { useMessages } from '../core/store'
import type { Instrument, Lane, LaneNote, Press, SurfaceProps } from './instrument'
import { guitarTone } from './synth'
import { useKeys } from './useKeys'

/** Strings from the 6th (low E) to the 1st (high E). */
const STRINGS = [40, 45, 50, 55, 59, 64]
/** On the right side of the keyboard, where the right hand rests. */
const STRING_KEYS: [string, string][] = [['KeyG', 'G'], ['KeyH', 'H'], ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyL', 'L'], ['Semicolon', '; Ç']]
const FRETS = 7
const TOP = STRINGS[5] + 12

export const CHORDS = ['C', 'D', 'Dm', 'E', 'Em', 'F', 'G', 'A', 'Am', 'Bm']
const CHORD_KEYS: [string, string][] = [
  ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d): [string, string] => [`Digit${d}`, d]),
  ['Minus', '-'], ['Equal', '='], ['KeyQ', 'Q'], ['KeyW', 'W'], ['KeyE', 'E'], ['KeyR', 'R'], ['KeyT', 'T'], ['KeyY', 'Y'], ['KeyU', 'U'], ['KeyI', 'I'],
]

type Shape = (number | null)[]
/** Barre chords, which the lowest fret search does not find. */
const BARRE: Record<string, Shape> = { F: [1, 3, 3, 2, 1, 1], Bm: [null, 2, 4, 4, 3, 2] }

/** Fret of each string, 6th to 1st; null is a muted string. */
export function chordShape(symbol: string): Shape {
  if (BARRE[symbol]) return BARRE[symbol]
  const { bass, classes } = parseChord(symbol)
  const lowest = (open: number, wanted: number[]) => {
    const fret = [0, 1, 2, 3, 4].find((f) => wanted.includes((open + f) % 12))
    return fret ?? null
  }
  const bassString = STRINGS.findIndex((open) => lowest(open, [bass]) !== null)
  return STRINGS.map((open, i) => (i < bassString ? null : lowest(open, i === bassString ? [bass] : classes)))
}

function voicing({ pitch, chord }: Press): number[] {
  return chord ? chordShape(chord).flatMap((fret, i) => (fret === null ? [] : [STRINGS[i] + fret])) : [pitch]
}

function fold(pitch: number): number {
  while (pitch < STRINGS[0]) pitch += 12
  while (pitch > TOP) pitch -= 12
  return pitch
}

/** String and fret for a pitch, avoiding strings already taken. */
function locate(pitch: number, busy: Set<number>): { string: number; fret: number } | null {
  for (let string = 5; string >= 0; string--) {
    const fret = pitch - STRINGS[string]
    if (fret >= 0 && fret <= 12 && !busy.has(string)) return { string, fret }
  }
  return null
}

const sideBySide = (lanes: Omit<Lane, 'left' | 'width'>[]): Lane[] =>
  lanes.map((lane, i) => ({ ...lane, left: i / lanes.length, width: 1 / lanes.length }))

function arrange(notes: Note[]): { lanes: Lane[]; placed: LaneNote[] } {
  if (notes.some((n) => n.chord)) {
    const names = [...new Set(notes.flatMap((n) => n.chord ?? []))]
    // Chords on the panel keep their key; the others take the keys left over.
    const spare = CHORD_KEYS.slice(CHORDS.length)
    const lanes = names.flatMap((chord) => {
      const key = CHORD_KEYS[CHORDS.indexOf(chord)] ?? spare.shift()
      return key ? [{ id: chord, chord, pitch: 48 + parseChord(chord).root, code: key[0], keyLabel: key[1] }] : []
    })
    lanes.sort((a, b) => CHORD_KEYS.findIndex((k) => k[0] === a.code) - CHORD_KEYS.findIndex((k) => k[0] === b.code))
    const known = new Set(lanes.map((l) => l.id))
    return { lanes: sideBySide(lanes), placed: notes.flatMap((note) => (note.chord && known.has(note.chord) ? [{ lane: note.chord, note, pitches: voicing(note) }] : [])) }
  }
  const busy = new Map<number, Set<number>>()
  const placed = notes.toSorted((a, b) => b.pitch - a.pitch).flatMap((note) => {
    const used = busy.get(note.start) ?? new Set()
    busy.set(note.start, used)
    const spot = locate(fold(note.pitch), used)
    if (!spot) return []
    used.add(spot.string)
    return [{ lane: String(spot.string), note, pitches: [note.pitch], fret: spot.fret }]
  })
  return { lanes: sideBySide(STRINGS.map((pitch, i) => ({ id: String(i), pitch, code: STRING_KEYS[i][0], keyLabel: STRING_KEYS[i][1] }))), placed }
}

function GuitarSurface({ names, onPlay, onRelease, sounding, mark }: SurfaceProps) {
  const m = useMessages().guitar
  const [held, setHeld] = useState<string | null>(null)
  const [ringing, setRinging] = useState<string | null>(null)
  const markedChord = mark?.press.chord
  const shape = markedChord ? chordShape(markedChord) : held ? chordShape(held) : null
  const markedSpot = mark && !markedChord ? locate(fold(mark.press.pitch), new Set()) : null

  const playChord = (chord: string) => {
    setHeld(chord)
    setRinging(chord)
    onPlay({ chord, pitch: voicing({ chord, pitch: 0 })[0] })
  }
  const releaseChord = (chord: string) => {
    setRinging(null)
    onRelease({ chord, pitch: voicing({ chord, pitch: 0 })[0] })
  }
  const stringPitch = (string: number) => {
    const fret = held ? chordShape(held)[string] : 0
    return fret === null ? null : STRINGS[string] + fret
  }
  const chordOf = (code: string) => CHORDS[CHORD_KEYS.findIndex(([c]) => c === code)]
  const [plucked, setPlucked] = useState<Record<string, number>>({})

  const entered = useRef<() => void>(undefined)
  useKeys(
    (code) => {
      if (code === 'Enter') {
        const { pitch, chord } = (document.activeElement as HTMLElement).dataset
        if (chord) playChord(chord)
        else if (pitch) onPlay({ pitch: Number(pitch) })
        entered.current = chord ? () => releaseChord(chord) : () => onRelease({ pitch: Number(pitch) })
        return !!(chord || pitch)
      }
      const chord = chordOf(code)
      if (chord) return playChord(chord), true
      const string = STRING_KEYS.findIndex(([c]) => c === code)
      if (string < 0) return false
      const pitch = stringPitch(string)
      if (pitch !== null) {
        setPlucked((p) => ({ ...p, [code]: pitch }))
        onPlay({ pitch })
      }
      return true
    },
    (code) => {
      if (code === 'Enter') return entered.current?.()
      const chord = chordOf(code)
      if (chord) return releaseChord(chord)
      if (plucked[code] !== undefined) onRelease({ pitch: plucked[code] })
      setPlucked(({ [code]: _gone, ...rest }) => rest)
    },
  )

  const active = new Set([...Object.values(plucked), ...(ringing ? voicing({ chord: ringing, pitch: 0 }) : []), ...(sounding ?? [])])
  return (
    <div className="guitar">
      <div className="chords" role="group" aria-label={m.chords}>
        {CHORDS.map((chord, i) => (
          <button
            key={chord}
            data-chord={chord}
            className="chord"
            data-on={ringing === chord || undefined}
            data-held={held === chord || undefined}
            data-mark={markedChord === chord ? mark?.kind : undefined}
            style={{ '--note': colorOf(parseChord(chord).root) } as React.CSSProperties}
            onPointerDown={() => playChord(chord)}
            onPointerUp={() => releaseChord(chord)}
            onPointerLeave={() => ringing === chord && releaseChord(chord)}
          >
            {chordName(chord, names)}<kbd>{CHORD_KEYS[i][1]}</kbd>
          </button>
        ))}
        <button className="chord open" data-held={!held || undefined} onClick={() => setHeld(null)}>{m.open}</button>
      </div>
      <div className="fretboard" role="group" aria-label={m.fretboard}>
        {STRINGS.map((open, string) => ({ open, string })).reverse().map(({ open, string }) => (
          <div className="string" key={string} style={{ '--gauge': `${3.4 - string * 0.45}px` } as React.CSSProperties}>
            <kbd>{STRING_KEYS[string][1]}</kbd>
            {Array.from({ length: FRETS + 1 }, (_, fret) => {
              const pitch = open + fret
              const held = shape?.[string] === fret
              const spot = markedSpot?.string === string && markedSpot.fret === fret
              return (
                <button
                  key={fret}
                  data-pitch={pitch}
                  // One stop for Tab; the arrows walk over the others.
                  tabIndex={(markedSpot ? spot : string === 5 && fret === 0) ? 0 : -1}
                  className="fret"
                  data-open={fret === 0 || undefined}
                  data-dot={(string === 2 && [3, 5, 7].includes(fret)) || undefined}
                  data-held={held || undefined}
                  data-on={(active.has(pitch) && (held || !shape)) || undefined}
                  data-mark={spot ? mark?.kind : held && markedChord ? mark?.kind : undefined}
                  style={{ '--note': colorOf(pitch) } as React.CSSProperties}
                  aria-label={`${noteName(pitch, names)}, ${m.spot(6 - string, fret)}`}
                  onPointerDown={() => onPlay({ pitch })}
                  onPointerUp={() => onRelease({ pitch })}
                  onPointerLeave={(e) => e.buttons === 1 && onRelease({ pitch })}
                  onPointerCancel={() => onRelease({ pitch })}
                >
                  <span>{fret === 0 && shape && shape[string] === null ? '×' : noteName(pitch, names)}</span>
                </button>
              )
            })}
          </div>
        ))}
        <div className="fret-numbers" aria-hidden="true">
          {Array.from({ length: FRETS + 1 }, (_, i) => <span key={i}>{i || ''}</span>)}
        </div>
      </div>
      <p className="hint">{m.help}</p>
    </div>
  )
}

export const guitar: Instrument = {
  id: 'guitar', road: 'strings', release: 0.14, strum: 0.016, synthesize: guitarTone,
  recordings: ['E2', 'G#2', 'B2', 'D3', 'F#3', 'G3', 'A3', 'B3', 'C#4', 'E4', 'G#4', 'B4', 'D#5', 'F#5', 'A5'],
  voicing, arrange, Surface: GuitarSurface,
}
