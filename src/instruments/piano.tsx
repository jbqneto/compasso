import { useEffect, useRef, useState } from 'react'
import { colorOf, isBlack, noteName, parseChord, type Note } from '../core/music'
import { useMessages } from '../core/store'
import type { Instrument, Lane, Press, SurfaceProps } from './instrument'
import { pianoTone } from './synth'
import { useKeys } from './useKeys'

const FIRST = 60
const LAST = 76
const HOME = 'ASDFGHJKL;'
const TOP = 'QWERTYUIOP'

/** Computer keys from a white key up: home row for the white keys, top row for the black ones, each between its neighbors. */
function keysFrom(first: number) {
  const keys: { pitch: number; code: string; label: string }[] = []
  for (let pitch = first, white = 0; white < HOME.length; pitch++) {
    const letter = isBlack(pitch) ? TOP[white] : HOME[white++]
    keys.push({ pitch, code: letter === ';' ? 'Semicolon' : `Key${letter}`, label: letter === ';' ? '; Ç' : letter })
  }
  return keys
}

/** `steps` white keys above (or below) a white key. */
function whiteStep(pitch: number, steps: number) {
  for (let left = Math.abs(steps); left > 0; ) if (!isBlack((pitch += Math.sign(steps)))) left--
  return pitch
}
/** The 88 keys of a real piano, A0 to C8. */
const LOWEST = 21
const HIGHEST = 108
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

/** White keys before each note of the octave, and how far black keys sit off the gap between them, as on a real keyboard. */
const WHITES = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]
const NUDGE: Record<number, number> = { 1: -0.1, 3: 0.1, 6: -0.13, 8: 0, 10: 0.13 }
const BLACK_WIDTH = 0.58
const whitesBefore = (pitch: number) => Math.floor(pitch / 12) * 7 + WHITES[pitch % 12]

/** Position and width of a key between two white keys, as fractions of that stretch of keyboard. */
function keyBox(pitch: number, from: number, to: number) {
  const total = whitesBefore(to) - whitesBefore(from) + 1
  const start = whitesBefore(pitch) - whitesBefore(from)
  if (!isBlack(pitch)) return { left: start / total, width: 1 / total }
  return { left: (start + 1 + NUDGE[pitch % 12] - BLACK_WIDTH / 2) / total, width: BLACK_WIDTH / total }
}

function voicing({ pitch, chord }: Press): number[] {
  if (!chord) return [pitch]
  const { bass, classes } = parseChord(chord)
  return [36 + bass, ...classes.map((c) => 48 + c)].sort((a, b) => a - b)
}

/** Moves the note, by octaves, into the available keys. */
function fold(pitch: number): number {
  while (pitch < FIRST) pitch += 12
  while (pitch > LAST) pitch -= 12
  return pitch
}

function arrange(notes: Note[]) {
  const pitches = notes.flatMap((n) => voicing(n))
  const shifts = [0, 12, -12, 24, -24]
  const fits = (shift: number) => pitches.filter((p) => p + shift >= FIRST && p + shift <= LAST).length
  const shift = shifts.reduce((best, s) => (fits(s) > fits(best) ? s : best))
  const placed = notes.flatMap((note) => {
    const byKey = new Map<number, number[]>()
    for (const pitch of voicing(note)) {
      const key = fold(pitch + shift)
      byKey.set(key, [...(byKey.get(key) ?? []), pitch])
    }
    return [...byKey].map(([key, group]) => ({ lane: String(key), note, pitches: group }))
  })
  // The right hand rests on the right side of the computer keyboard, so the last key goes to the highest note, with room for five fingers.
  const used = placed.map((p) => Number(p.lane))
  const [low, high] = used.length ? [Math.min(...used), Math.max(...used)].map((p, i) => (isBlack(p) ? p + (i ? 1 : -1) : p)) : [FIRST, LAST]
  const last = Math.max(high, whiteStep(low, 4))
  const first = Math.min(FIRST, whiteStep(last, 1 - HOME.length))
  // Every key is there, not only the ones the song uses, so finding the right one is part of the game.
  const lanes: Lane[] = keysFrom(first).map(({ pitch, code, label }) => ({ id: String(pitch), pitch, code, keyLabel: label, ...keyBox(pitch, first, whiteStep(first, HOME.length - 1)) }))
  return { lanes, placed }
}

/** Closer to the edge of the key is louder, like the leverage of a real one. Pens report their own pressure. */
function touch(e: React.PointerEvent) {
  if (e.pointerType === 'pen' && e.pressure) return Math.max(0.2, e.pressure)
  const box = e.currentTarget.getBoundingClientRect()
  return 0.3 + 0.7 * Math.min(1, Math.max(0, (e.clientY - box.top) / box.height))
}

function PianoSurface({ names, onPlay, onRelease, onPedal, sounding, mark, first = FIRST }: SurfaceProps) {
  const m = useMessages().piano
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set())
  const [octave, setOctave] = useState(0)
  const [pedal, setPedal] = useState(false)
  // A touch fires pointerenter right before pointerdown: without this, the note would sound twice.
  const down = useRef(new Set<number>())
  const press = (pitch: number, velocity?: number) => {
    if (down.current.has(pitch) || pitch < LOWEST || pitch > HIGHEST) return
    down.current.add(pitch)
    setPressed((s) => new Set(s).add(pitch))
    onPlay({ pitch, velocity })
  }
  const release = (pitch: number) => {
    down.current.delete(pitch)
    setPressed((s) => new Set([...s].filter((p) => p !== pitch)))
    onRelease({ pitch })
  }
  const keys = keysFrom(first + octave * 12)
  const pitchOf = (code: string) => keys.find((k) => k.code === code)?.pitch ?? null
  const changeOctave = (next: number) => {
    pressed.forEach(release)
    setOctave(Math.max(-3, Math.min(2, next)))
  }
  const holdPedal = (on: boolean) => {
    setPedal(on)
    onPedal?.(on)
  }
  const entered = useRef<number | null>(null)
  useKeys(
    (code) => {
      if (code === 'Enter') {
        const focused = (document.activeElement as HTMLElement).dataset.pitch
        if (focused) press((entered.current = Number(focused)))
        return !!focused
      }
      if (code === 'KeyZ' || code === 'KeyX') return changeOctave(octave + (code === 'KeyZ' ? -1 : 1)), true
      if (code === 'KeyV') return holdPedal(true), true
      const pitch = pitchOf(code)
      if (pitch !== null) press(pitch)
      return pitch !== null
    },
    (code) => {
      if (code === 'Enter') return entered.current !== null && release(entered.current)
      if (code === 'KeyV') holdPedal(false)
      const pitch = pitchOf(code)
      if (pitch !== null) release(pitch)
    },
  )

  const target = mark ? voicing(mark.press) : []
  // The 88 keys keep their real proportions, so they rarely fit: follow the requested key or the chosen octave.
  const keyboard = useRef<HTMLDivElement>(null)
  const center = target[0] ?? first + octave * 12 + 5
  useEffect(() => {
    const box = keyboard.current!
    const { left } = keyBox(center, LOWEST, HIGHEST)
    box.scrollTo({ left: left * box.scrollWidth - box.clientWidth / 2 })
  }, [center])

  return (
    <div className="piano-wrap">
      <div className="piano" ref={keyboard} role="group" aria-label={m.label}>
        <div className="keys">
          {range(LOWEST, HIGHEST).map((pitch) => {
            const key = keys.find((k) => k.pitch === pitch)
            const { left, width } = keyBox(pitch, LOWEST, HIGHEST)
            const octaveNumber = Math.floor(pitch / 12) - 1
            return (
              <button
                key={pitch}
                data-pitch={pitch}
                // One stop for Tab; the arrows walk over the others.
                tabIndex={pitch === center ? 0 : -1}
                className={`key ${isBlack(pitch) ? 'black' : 'white'}`}
                data-on={pressed.has(pitch) || sounding?.has(pitch) || undefined}
                data-mark={target.includes(pitch) ? mark?.kind : undefined}
                style={{ '--note': colorOf(pitch), left: `${left * 100}%`, width: `${width * 100}%` } as React.CSSProperties}
                aria-label={`${noteName(pitch, names)} ${octaveNumber}`}
                onPointerDown={(e) => {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                  press(pitch, touch(e))
                }}
                onPointerEnter={(e) => e.buttons === 1 && press(pitch, touch(e))}
                onPointerUp={() => release(pitch)}
                onPointerLeave={() => down.current.has(pitch) && release(pitch)}
                onPointerCancel={() => release(pitch)}
              >
                {key && <kbd>{key.label}</kbd>}
                <span className="key-name">{noteName(pitch, names)}{pitch % 12 === 0 && <sub>{octaveNumber}</sub>}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="piano-foot">
        <button className="secondary" onClick={() => changeOctave(octave - 1)} disabled={octave === -3}><kbd>Z</kbd> {m.down}</button>
        <button className="pedal" aria-pressed={pedal} onClick={() => holdPedal(!pedal)}><i /><span>{m.pedal} <kbd>V</kbd></span></button>
        <button className="secondary" onClick={() => changeOctave(octave + 1)} disabled={octave === 2}><kbd>X</kbd> {m.up}</button>
        <p className="hint">{m.help}</p>
      </div>
    </div>
  )
}

export const piano: Instrument = {
  id: 'piano', road: 'keys', release: 0.09, strum: 0, synthesize: pianoTone,
  recordings: ['A0', 'D#1', 'A1', 'D#2', 'A2', 'C3', 'D#3', 'A3', 'C4', 'D#4', 'F#4', 'A4', 'C5', 'D#5', 'A5', 'D#6', 'A6', 'D#7', 'A7'],
  voicing, arrange, Surface: PianoSurface,
}
