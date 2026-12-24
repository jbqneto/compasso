import { useEffect, useRef, useState } from 'react'
import { colorOf, isBlack, noteName, parseChord, type Note } from '../core/music'
import { useMessages } from '../core/store'
import type { Instrument, Lane, Press, SurfaceProps } from './instrument'
import { pianoTone } from './synth'
import { useKeys } from './useKeys'

/** Computer keys starting at C: home row for the white keys, top row for the black ones. */
const KEYS: [string, string][] = [
  ['KeyA', 'A'], ['KeyW', 'W'], ['KeyS', 'S'], ['KeyE', 'E'], ['KeyD', 'D'], ['KeyF', 'F'], ['KeyT', 'T'], ['KeyG', 'G'], ['KeyY', 'Y'],
  ['KeyH', 'H'], ['KeyU', 'U'], ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyO', 'O'], ['KeyL', 'L'], ['KeyP', 'P'], ['Semicolon', '; Ç'],
]
const FIRST = 60
const LAST = FIRST + KEYS.length - 1
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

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
  const lanes: Lane[] = [...new Set(placed.map((p) => Number(p.lane)))]
    .sort((a, b) => a - b)
    .map((pitch) => ({ id: String(pitch), pitch, code: KEYS[pitch - FIRST][0], keyLabel: KEYS[pitch - FIRST][1] }))
  return { lanes, placed }
}

function PianoSurface({ names, onPlay, onRelease, sounding, mark }: SurfaceProps) {
  const m = useMessages().piano
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set())
  const [octave, setOctave] = useState(0)
  // A touch fires pointerenter right before pointerdown: without this, the note would sound twice.
  const down = useRef(new Set<number>())
  const press = (pitch: number) => {
    if (down.current.has(pitch)) return
    down.current.add(pitch)
    setPressed((s) => new Set(s).add(pitch))
    onPlay({ pitch })
  }
  const release = (pitch: number) => {
    down.current.delete(pitch)
    setPressed((s) => new Set([...s].filter((p) => p !== pitch)))
    onRelease({ pitch })
  }
  const pitchOf = (code: string) => {
    const index = KEYS.findIndex(([c]) => c === code)
    return index < 0 ? null : FIRST + index + octave * 12
  }
  const changeOctave = (next: number) => {
    pressed.forEach(release)
    setOctave(Math.max(-1, Math.min(1, next)))
  }
  useKeys(
    (code) => {
      if (code === 'KeyZ' || code === 'KeyX') changeOctave(octave + (code === 'KeyZ' ? -1 : 1))
      const pitch = pitchOf(code)
      if (pitch !== null) press(pitch)
      return pitch !== null || code === 'KeyZ' || code === 'KeyX'
    },
    (code) => {
      const pitch = pitchOf(code)
      if (pitch !== null) release(pitch)
    },
  )

  const target = mark ? voicing(mark.press) : []
  // On narrow screens the keyboard does not fit: follow the requested key or the chosen octave.
  const keyboard = useRef<HTMLDivElement>(null)
  const center = target[0] ?? FIRST + octave * 12 + 5
  useEffect(() => {
    const box = keyboard.current!
    const key = box.children[center - 48] as HTMLElement | undefined
    if (key) box.scrollTo({ left: key.offsetLeft - box.clientWidth / 2 + key.offsetWidth / 2 })
  }, [center])

  return (
    <div className="piano-wrap">
      <div className="piano" ref={keyboard} role="group" aria-label={m.label}>
        {range(48, 84).map((pitch) => {
          const key = KEYS[pitch - FIRST - octave * 12]
          return (
            <button
              key={pitch}
              className={`key ${isBlack(pitch) ? 'black' : 'white'}`}
              data-on={pressed.has(pitch) || sounding?.has(pitch) || undefined}
              data-mark={target.includes(pitch) ? mark?.kind : undefined}
              style={{ '--note': colorOf(pitch) } as React.CSSProperties}
              aria-label={`${noteName(pitch, names)} ${Math.floor(pitch / 12) - 1}`}
              onPointerDown={(e) => {
                e.currentTarget.releasePointerCapture(e.pointerId)
                press(pitch)
              }}
              onPointerEnter={(e) => e.buttons === 1 && press(pitch)}
              onPointerUp={() => release(pitch)}
              onPointerLeave={() => down.current.has(pitch) && release(pitch)}
              onPointerCancel={() => release(pitch)}
              onKeyDown={(e) => e.key === 'Enter' && !e.repeat && press(pitch)}
              onKeyUp={(e) => e.key === 'Enter' && release(pitch)}
            >
              <span className="key-name">{noteName(pitch, names)}</span>
              {key && <kbd>{key[1]}</kbd>}
            </button>
          )
        })}
      </div>
      <p className="hint">
        <button className="link" onClick={() => changeOctave(octave - 1)} disabled={octave === -1}><kbd>Z</kbd> {m.down}</button>
        <button className="link" onClick={() => changeOctave(octave + 1)} disabled={octave === 1}><kbd>X</kbd> {m.up}</button>
      </p>
    </div>
  )
}

export const piano: Instrument = {
  id: 'piano', release: 0.09, strum: 0, synthesize: pianoTone,
  recordings: ['A1', 'D#2', 'A2', 'C3', 'D#3', 'A3', 'C4', 'D#4', 'F#4', 'A4', 'C5', 'D#5', 'A5', 'D#6', 'A6'],
  voicing, arrange, Surface: PianoSurface,
}
