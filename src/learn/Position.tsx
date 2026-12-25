import { useEffect, useRef } from 'react'
import { chordName, colorOf, isBlack, noteName, type Song } from '../core/music'
import { setState, useMessages, useNoteNames, useStore } from '../core/store'
import { instruments } from '../instruments'
import { chordShape } from '../instruments/guitar'
import type { Lane } from '../instruments/instrument'
import { Hand, type Tip } from '../ui/Hand'
import { Icon } from '../ui/Icon'
import { CHORD_FINGERS, startingHand, typingFinger } from './fingers'
import type { Lesson } from './lessons'

type Tips = Map<number, Tip>
interface Spot { string: number; fret: number; finger: number }

const KEY = 48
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

  let figure
  let steps: string[]
  if (start) {
    const [finger, pitch] = [...start.keys].sort((a, b) => a[1] - b[1])[0]
    steps = [
      hands === 'real' ? m.middleC : hands === 'touch' ? m.pianoTouch : m.pianoComputer(finger, lanes.find((l) => l.pitch === pitch)!.keyLabel),
      m.numbers,
      start.moves ? m.moves : m.still,
      ...(hands === 'real' ? [m.curved] : []),
    ]
    figure = hands === 'computer' ? <Keyboard lanes={lanes} used={used} nameOf={nameOf} fingers={start.keys} /> : <Piano lanes={lanes} nameOf={nameOf} keys={start.keys} hand={hands === 'real'} />
  } else {
    const strings = placed.toSorted((a, b) => a.note.start - b.note.start).map((p) => Number(p.lane))
    const plucks = strings.filter((s, i) => i && s !== strings[i - 1]).length > strings.length * 0.7
    const spots = [...new Map(placed.flatMap(({ lane, fret, note }): [string, Spot][] => (fret ? [[`${lane}-${fret}`, { string: Number(lane), fret, finger: note.finger ?? fret }]] : []))).values()]
    if (hands === 'computer') {
      steps = chords ? [m.chordKeys] : [m.stringKeys, m.fretted]
      figure = <Keyboard lanes={lanes} used={used} nameOf={nameOf} />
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
          <figure><HandFan side="left" labels={['', '1', '2', '3', '4']} /><figcaption>{m.left}</figcaption></figure>
          <figure><HandFan side="right" labels={['p', 'i', 'm', 'a', '']} /><figcaption>{m.right}</figcaption></figure>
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
      <button className="primary" ref={ready} onClick={onReady}><Icon name="play" />{m.ready}</button>
    </div>
  )
}

function Piano({ lanes, nameOf, keys, hand }: { lanes: Lane[]; nameOf: (lane: Lane) => string; keys: Map<number, number>; hand: boolean }) {
  const width = 640
  const height = 300
  const unit = width / 10
  const tips: Tips = new Map([...keys].map(([finger, pitch]) => {
    const lane = lanes.find((l) => l.pitch === pitch)!
    const reach = [0.86, 0.74, 0.68, 0.72, 0.8][finger - 1]
    return [finger, { x: (lane.left + lane.width / 2) * width, y: height * (isBlack(pitch) ? 0.5 : reach), label: String(finger) }]
  }))
  const ordered = lanes.toSorted((a, b) => Number(isBlack(a.pitch)) - Number(isBlack(b.pitch)))
  return (
    <svg viewBox={`0 -30 ${width} ${hand ? 530 : height + 34}`} role="img" aria-label={[...keys].map(([finger, pitch]) => `${finger}: ${nameOf(lanes.find((l) => l.pitch === pitch)!)}`).join(', ')}>
      {ordered.map((lane) => {
        const black = isBlack(lane.pitch)
        const on = [...keys.values()].includes(lane.pitch)
        return (
          <rect key={lane.id} x={lane.left * width + 1} width={lane.width * width - 2} height={black ? height * 0.6 : height} rx={5}
            fill={on ? colorOf(lane.pitch) : black ? '#1b100c' : '#fffaf0'} stroke="#1b100c" strokeWidth={1.5} />
        )
      })}
      {hand
        ? <Hand side="right" tips={tips} unit={unit} />
        : [...tips.values()].map((tip) => <Badge key={tip.label} x={tip.x} y={tip.y} label={tip.label!} />)}
      {lanes.filter((l) => !isBlack(l.pitch)).map((lane) => (
        // Above the keys, where the hand does not cover them.
        <text key={lane.id} className="figure-name" x={(lane.left + lane.width / 2) * width} y={-14}>{nameOf(lane)}</text>
      ))}
    </svg>
  )
}

function Keyboard({ lanes, used, nameOf, fingers }: { lanes: Lane[]; used: Set<string>; nameOf: (lane: Lane) => string; fingers?: Map<number, number> }) {
  const chords = lanes.some((l) => l.chord)
  const rows = chords ? ROWS.slice(0, 2) : ROWS.slice(1)
  const spot = (code: string) => {
    const row = rows.findIndex((r) => r.codes.includes(code))
    return { x: (rows[row].x + rows[row].codes.indexOf(code) + 0.5) * KEY, y: (row + 0.5) * KEY * 1.4 }
  }
  /** The finger lands on the front of the key, so the letter stays visible. */
  const tip = (code: string, label: string): Tip => ({ x: spot(code).x, y: spot(code).y + 13, label })
  const left: Tips = new Map()
  const right: Tips = new Map()
  const code = (pitch: number) => lanes.find((l) => l.pitch === pitch)!.code
  if (fingers) for (const [finger, pitch] of fingers) right.set(finger, tip(code(pitch), String(finger)))
  else if (chords) {
    for (const lane of lanes) {
      const { hand, finger } = typingFinger(lane.code)
      const tips = hand === 'left' ? left : right
      if (!tips.has(finger)) tips.set(finger, tip(lane.code, String(finger)))
    }
  } else {
    // The thumb looks after the three bass strings; it waits on the first one the song needs.
    const bass = lanes.slice(0, 3).find((l) => used.has(l.id)) ?? lanes[2]
    ;[bass, ...lanes.slice(3)].forEach((lane, i) => right.set(i + 1, tip(lane.code, 'pima'[i])))
  }
  const reach = Math.max(...[...left.values(), ...right.values()].map((t) => t.y))
  return (
    <svg viewBox={`-60 -4 ${12 * KEY + 80} ${reach + KEY * 3.75 + 12}`} role="img" aria-label={lanes.filter((l) => used.has(l.id)).map((l) => `${l.keyLabel}: ${nameOf(l)}`).join(', ')}>
      {rows.flatMap((row) => row.codes.map((id) => {
        const lane = lanes.find((l) => l.code === id)
        const on = lane && used.has(lane.id)
        const { x, y } = spot(id)
        return (
          <g key={id} className="cap" data-on={on || undefined}>
            <rect x={x - KEY / 2 + 2} y={y - KEY * 0.64} width={KEY - 4} height={KEY * 1.28} rx={9} style={on ? { fill: colorOf(lane.pitch) } : undefined} />
            <text x={x} y={y - 19}>{keyFace(id)}</text>
          </g>
        )
      }))}
      {left.size > 0 && <Hand side="left" tips={left} unit={KEY} />}
      {right.size > 0 && <Hand side="right" tips={right} unit={KEY} />}
    </svg>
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
function HandFan({ side, labels }: { side: 'left' | 'right'; labels: string[] }) {
  const flip = (x: number) => (side === 'right' ? x : 220 - x)
  const tips: Tips = new Map([[26, 128], [66, 40], [106, 22], [146, 36], [184, 72]].map(([x, y], i) => [i + 1, { x: flip(x), y, label: labels[i] }]))
  return <svg viewBox="0 0 220 260" aria-hidden="true"><Hand side={side} tips={tips} unit={40} /></svg>
}
