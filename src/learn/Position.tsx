import { useEffect, useRef, useState } from 'react'
import { chordName, colorOf, isBlack, noteName, type Song } from '../core/music'
import { setState, useMessages, useNoteNames, useStore } from '../core/store'
import { instruments } from '../instruments'
import { chordShape } from '../instruments/guitar'
import type { Lane } from '../instruments/instrument'
import { useKeys } from '../instruments/useKeys'
import { useLiveNotes } from '../instruments/useLiveNotes'
import { FingerLabel, Hand, type Tips } from '../ui/Hand'
import { Icon } from '../ui/Icon'
import { KeyHint } from '../ui/KeyHint'
import { CHORD_FINGERS, startingHand, typingFinger } from './fingers'
import type { Lesson } from './lessons'

interface Spot { string: number; fret: number; finger: number }

const KEY = 48
const ROW = 78
const ROWS = [
  { x: 0, codes: [...'1234567890'].map((d) => `Digit${d}`).concat('Minus', 'Equal') },
  { x: 0.5, codes: [...'QWERTYUIOP'].map((l) => `Key${l}`) },
  { x: 0.75, codes: [...'ASDFGHJKL'].map((l) => `Key${l}`).concat('Semicolon') },
]
const keyFace = (code: string) => ({ Minus: '-', Equal: '=', Semicolon: '; Ç' })[code] ?? code.at(-1)!

/** The step before the first note: where each finger goes, for the way the person is going to play. */
export function Position({ lesson, song, onReady }: { lesson: Lesson; song: Song; onReady: () => void }) {
  const all = useMessages()
  const m = all.position
  const names = useNoteNames()
  const live = useLiveNotes(lesson.instrument)
  const hands = useStore((s) => s.hands)
  const notes = song.notes.filter((n) => n.instrument === lesson.instrument)
  const { lanes, placed } = instruments[lesson.instrument].arrange(notes)
  const used = new Set(placed.map((p) => p.lane))
  const chords = notes.some((n) => n.chord)
  const nameOf = (lane: Lane) => (lane.chord ? chordName(lane.chord, names) : noteName(lane.pitch, names))
  // Focusing the button would scroll past the drawing, which is what matters here.
  const ready = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    scrollTo(0, 0)
    ready.current?.focus({ preventScroll: true })
  }, [])
  const start = lesson.instrument === 'piano' ? startingHand(notes) : null

  const keyboard = <Keyboard lanes={lanes} used={used} start={start?.keys} onPlay={live.play} onRelease={live.release} />
  let figure
  let steps: string[]
  if (start) {
    const [finger, pitch] = [...start.keys].sort((a, b) => a[1] - b[1])[0]
    const key = lanes.find((l) => l.pitch === pitch)!.keyLabel
    steps = [
      hands === 'real' ? m.middleC : hands === 'touch' ? m.pianoTouch : `${m.pianoComputer(m.names[finger - 1], key)}${'ASDF'.includes(key) ? ` ${m.wide}` : ''}`,
      ...(hands === 'computer' ? [m.press] : [m.numbers]),
      start.moves ? m.moves : m.still,
      ...(hands === 'real' ? [m.curved] : []),
    ]
    figure = hands === 'computer' ? keyboard : <Piano lanes={lanes} nameOf={nameOf} keys={start.keys} hand={hands === 'real'} />
  } else {
    const strings = placed.toSorted((a, b) => a.note.start - b.note.start).map((p) => Number(p.lane))
    const plucks = strings.filter((s, i) => i && s !== strings[i - 1]).length > strings.length * 0.7
    const spots = [...new Map(placed.flatMap(({ lane, fret, note }): [string, Spot][] => (fret ? [[`${lane}-${fret}`, { string: Number(lane), fret, finger: note.finger ?? fret }]] : []))).values()]
    if (hands === 'computer') {
      steps = [chords ? m.chordKeys : m.stringKeys, m.press, ...(chords ? [] : [m.fretted])]
      figure = keyboard
    } else if (hands === 'touch') {
      steps = [chords ? m.chordTouch : m.stringTouch, ...(chords ? [] : [m.fretted])]
      figure = <Pads lanes={lanes} used={used} nameOf={nameOf} />
    } else {
      steps = [
        chords || spots.length ? m.leftHand : m.leftRests,
        chords ? m.strum : plucks ? m.pluck : m.alternate,
      ]
      figure = (
        <div className="necks">
          {chords
            ? lanes.map((lane) => <Neck key={lane.id} title={nameOf(lane)} {...chordSpots(lane.chord!)} />)
            : spots.length > 0 && <Neck spots={spots} />}
          <HandFan side="left" name={m.left} labels={['', '1', '2', '3', '4']} />
          <HandFan side="right" name={m.right} labels={['p', 'i', 'm', 'a', '']} />
        </div>
      )
    }
  }

  return (
    <div className="position">
      <h2>{m.title}</h2>
      <div className="choice" role="group" aria-label={m.how}>
        {(['computer', 'touch', 'real'] as const).map((id) => (
          <button key={id} aria-pressed={hands === id} onClick={() => setState({ hands: id })}>{id === 'real' ? m.real(all.instruments[lesson.instrument]) : m[id]}</button>
        ))}
      </div>
      <div className="position-figure">{figure}</div>
      <ul>{steps.map((step) => <li key={step}>{step}</li>)}</ul>
      {hands === 'real' && <p className="hint">{m.silent}</p>}
      <button className="primary" ref={ready} onClick={onReady}><Icon name="play" />{m.ready}<KeyHint>Enter</KeyHint></button>
    </div>
  )
}

function Piano({ lanes, nameOf, keys, hand }: { lanes: Lane[]; nameOf: (lane: Lane) => string; keys: Map<number, number>; hand: boolean }) {
  const m = useMessages().position
  const width = 640
  const height = 250
  const tips: Tips = new Map([...keys].map(([finger, pitch]) => {
    const lane = lanes.find((l) => l.pitch === pitch)!
    return [finger, { x: (lane.left + lane.width / 2) * width, y: isBlack(pitch) ? height * 0.49 : height * 0.7, label: String(finger), color: colorOf(pitch) }]
  }))
  const unit = Math.max(...lanes.map((l) => l.width)) * width
  const ordered = lanes.toSorted((a, b) => Number(isBlack(a.pitch)) - Number(isBlack(b.pitch)))
  return (
    <svg className={hand ? 'fade' : undefined} viewBox={`0 -52 ${width} ${hand ? 540 : height + 56}`} role="img" aria-label={[...keys].map(([finger, pitch]) => `${finger}: ${nameOf(lanes.find((l) => l.pitch === pitch)!)}`).join(', ')}>
      {ordered.map((lane) => {
        const black = isBlack(lane.pitch)
        const on = [...keys.values()].includes(lane.pitch)
        return (
          <rect key={lane.id} x={lane.left * width + 1} width={lane.width * width - 2} height={black ? height * 0.6 : height} rx={5}
            fill={on ? colorOf(lane.pitch) : black ? '#1b100c' : '#fffaf0'} stroke="#1b100c" strokeWidth={1.5} />
        )
      })}
      {hand && <Hand side="right" tips={tips} unit={unit} top={height * 0.8} />}
      {[...tips.values()].map((tip) => <FingerLabel key={tip.label} tip={tip} size={15} />)}
      {lanes.filter((l) => !isBlack(l.pitch)).map((lane) => (
        // Above the keys, where the hand does not cover them.
        <text key={lane.id} className="figure-name" x={(lane.left + lane.width / 2) * width} y={-14}>
          {nameOf(lane)}{lane.pitch === 60 && <tspan x={(lane.left + lane.width / 2) * width} dy={-19} fontSize={13}>{m.middle}</tspan>}
        </text>
      ))}
    </svg>
  )
}

/** Which finger waits over each key of the computer. */
function computerFingers(lanes: Lane[], start?: Map<number, number>): { lane: Lane; hand: 'left' | 'right'; finger: number; label: string }[] {
  const right = (lane: Lane, finger: number, label = String(finger)) => ({ lane, hand: 'right' as const, finger, label })
  if (start) return [...start].sort((a, b) => a[0] - b[0]).map(([finger, pitch]) => right(lanes.find((l) => l.pitch === pitch)!, finger))
  if (lanes[0].chord) {
    const all = lanes.map((lane) => ({ lane, ...typingFinger(lane.code) })).map((f) => ({ ...f, label: String(f.finger) }))
    return all.filter((f, i) => all.findIndex((o) => o.hand === f.hand && o.finger === f.finger) === i)
  }
  // The thumb looks after the three bass strings, and rests on the one next to the other fingers.
  return lanes.slice(2).map((lane, i) => right(lane, i + 1, 'pima'[i]))
}

/** The computer keyboard with the hands over it. The keys light up, and sound, as the person tries them. */
export function Keyboard({ lanes, used, start, onPlay, onRelease }: { lanes: Lane[]; used: Set<string>; start?: Map<number, number>; onPlay?: (lane: Lane) => void; onRelease?: (lane: Lane) => void }) {
  const m = useMessages().position
  const names = useNoteNames()
  const [down, setDown] = useState<ReadonlySet<string>>(new Set())
  const chords = lanes.some((l) => l.chord)
  const rows = chords ? ROWS.slice(0, 2) : ROWS.slice(1)
  const fingers = computerFingers(lanes, start)
  const laneOf = (code: string) => lanes.find((l) => l.code === code)
  useKeys(
    (code) => {
      const lane = onPlay && laneOf(code)
      if (!lane) return false
      setDown((s) => new Set(s).add(code))
      onPlay(lane)
      return true
    },
    (code) => {
      setDown((s) => new Set([...s].filter((c) => c !== code)))
      onRelease?.(laneOf(code)!)
    },
  )
  const spot = (code: string) => {
    const row = rows.findIndex((r) => r.codes.includes(code))
    return { x: (rows[row].x + rows[row].codes.indexOf(code) + 0.5) * KEY, y: (row + 0.5) * ROW }
  }
  const tipsOf = (hand: 'left' | 'right'): Tips => new Map(fingers.filter((f) => f.hand === hand).map(({ lane, finger, label }) => {
    const { x, y } = spot(lane.code)
    return [finger, { x, y: y + 20, label, color: colorOf(lane.pitch), lit: down.has(lane.code) }]
  }))
  const [left, right] = [tipsOf('left'), tipsOf('right')]
  // The hands rest on the front of the lowest row in use, below the numbers of the keys.
  const top = Math.max(...fingers.map((f) => spot(f.lane.code).y)) + 35
  const nameOf = (lane: Lane) => (lane.chord ? chordName(lane.chord, names) : noteName(lane.pitch, names))
  return (
    <>
      <svg className="fade" viewBox={`-14 -14 ${12 * KEY + 28} ${top + KEY * 4.7 + 14}`} role="img" aria-label={fingers.map((f) => `${f.lane.keyLabel}: ${nameOf(f.lane)}`).join(', ')}>
        <rect className="keyboard-body" x={-10} y={-10} width={12 * KEY + 20} height={ROW * 2 + 20} rx={16} />
        {rows.flatMap((row) => row.codes.map((id) => {
          const lane = laneOf(id)
          const on = lane && (used.has(lane.id) || fingers.some((f) => f.lane === lane))
          const { x, y } = spot(id)
          return (
            <g key={id} className="cap" data-on={on || undefined} data-down={down.has(id) || undefined}>
              <rect x={x - KEY / 2 + 2} y={y - ROW / 2 + 2} width={KEY - 4} height={ROW - 4} rx={9} style={on ? { fill: colorOf(lane.pitch) } : undefined} />
              <text x={x} y={y - 24}>{keyFace(id)}</text>
              {on && <text className="cap-note" x={x} y={y - 5}>{nameOf(lane)}</text>}
            </g>
          )
        }))}
        {left.size > 0 && <Hand side="left" tips={left} unit={KEY} top={top} />}
        {right.size > 0 && <Hand side="right" tips={right} unit={KEY} top={top} />}
        {[...left.values(), ...right.values()].map((tip) => <FingerLabel key={tip.x} tip={tip} size={11} />)}
      </svg>
      <ul className="legend">
        {fingers.map(({ lane, hand, finger, label }) => (
          <li key={lane.id} style={{ '--note': colorOf(lane.pitch) } as React.CSSProperties}>
            <b>{label}</b> {left.size ? m.sided(m.names[finger - 1], hand) : m.names[finger - 1]} ({nameOf(lane)})
          </li>
        ))}
      </ul>
    </>
  )
}

function Pads({ lanes, used, nameOf }: { lanes: Lane[]; used: Set<string>; nameOf: (lane: Lane) => string }) {
  return (
    <svg viewBox="0 0 640 130" role="img" aria-label={lanes.map(nameOf).join(', ')}>
      {lanes.map((lane) => (
        <g key={lane.id} className="cap" data-on={used.has(lane.id) || undefined}>
          <rect x={lane.left * 640 + 5} y={5} width={lane.width * 640 - 10} height={120} rx={18} style={used.has(lane.id) ? { fill: colorOf(lane.pitch) } : undefined} />
          <text x={(lane.left + lane.width / 2) * 640} y={65} style={{ fontSize: 26 }}>{nameOf(lane)}</text>
        </g>
      ))}
    </svg>
  )
}

function chordSpots(chord: string) {
  const shape = chordShape(chord)
  return {
    spots: shape.flatMap((fret, string): Spot[] => (fret ? [{ string, fret, finger: Number(CHORD_FINGERS[chord]?.[string]) }] : [])),
    muted: shape.flatMap((fret, string) => (fret === null ? [string] : [])),
  }
}

/** The first frets as in the lesson: the thickest string at the bottom, the head of the guitar on the left. */
function Neck({ title, spots, muted = [] }: { title?: string; spots: Spot[]; muted?: number[] }) {
  const y = (string: number) => 20 + (5 - string) * 30
  const x = (fret: number) => 40 + (fret - 0.5) * 66
  const barre = title ? spots.filter((s) => s.finger === 1) : []
  return (
    <figure className="neck">
      {title && <figcaption>{title}</figcaption>}
      <svg viewBox="0 0 312 218" role="img" aria-label={spots.map((s) => `${s.finger}: ${6 - s.string}/${s.fret}`).join(', ')}>
        <rect x={36} y={6} width={272} height={178} rx={6} fill="#2b130b" />
        {[0, 1, 2, 3, 4].map((fret) => <path key={fret} d={`M${40 + fret * 66} 6V184`} stroke={fret ? '#a5988a' : '#efe7d8'} strokeWidth={fret ? 3 : 8} />)}
        {[0, 1, 2, 3, 4, 5].map((string) => <path key={string} d={`M36 ${y(string)}H308`} stroke="#d9c9a8" strokeWidth={3.6 - string * 0.45} />)}
        {muted.map((string) => <text key={string} className="figure-name" x={18} y={y(string)}>×</text>)}
        {barre.length > 1 && <path d={`M${x(barre[0].fret)} ${y(barre[0].string)}V${y(barre.at(-1)!.string)}`} stroke="#ffc145" strokeWidth={26} strokeLinecap="round" />}
        {spots.map((s) => <Badge key={`${s.string}-${s.fret}`} x={x(s.fret)} y={y(s.string)} label={String(s.finger)} />)}
        {[1, 2, 3, 4].map((fret) => <text key={fret} className="figure-name" x={x(fret)} y={203}>{fret}</text>)}
      </svg>
    </figure>
  )
}

const Badge = ({ x, y, label }: { x: number; y: number; label: string }) => (
  <g className="badge"><circle cx={x} cy={y} r={14} /><text x={x} y={y}>{label}</text></g>
)

/** An open hand, only to show the name of each finger. */
function HandFan({ side, labels, name }: { side: 'left' | 'right'; labels: string[]; name: string }) {
  const tips: Tips = new Map(labels.map((label, i) => [i + 1, { x: 110 + (side === 'right' ? i - 2 : 2 - i) * 40, y: 0, label }]))
  return (
    <figure>
      <figcaption>{name}</figcaption>
      <svg className="fade" viewBox="0 0 220 235" role="img" aria-label={name}><Hand side={side} tips={tips} unit={40} top={14} /></svg>
    </figure>
  )
}
