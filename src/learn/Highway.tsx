import { useEffect, useMemo, useRef, useState } from 'react'
import { clickEvents, now, noteEvents, outputDelay, pauseAudio, playNote, player, prepare, resumeAudio, schedule, unlockAudio } from '../core/audio'
import { chordName, colorOf, endOf, isBlack, noteName, type InstrumentId, type Song } from '../core/music'
import { RhythmGame, type Quality, type Result } from '../core/rhythmGame'
import { setState, useMessages, useNoteNames, useStore } from '../core/store'
import { instruments } from '../instruments'
import { useKeys } from '../instruments/useKeys'
import { Icon } from '../ui/Icon'
import { KeyHint } from '../ui/KeyHint'
import { Hand } from '../ui/Hand'
import { startingHand } from './fingers'
import { levels, type LevelId } from './levels'
import { Keyboard } from './Position'
import { roadWidth, Stage } from './stage'

type Verdict = Quality | 'missed' | 'off'

interface Props {
  song: Song
  instrument: InstrumentId
  level: LevelId
  onClose: () => void
  onFinish: (result: Result) => void
}

/** Splits what the person plays from what stays as backing. */
function split(song: Song, instrument: InstrumentId) {
  const own = song.notes.filter((n) => n.instrument === instrument)
  const mine = own.length ? own : song.notes.map((n) => ({ ...n, instrument }))
  const melody = mine.filter((n) => !n.chord)
  const played = melody.length ? melody : mine
  const backing = [...mine.filter((n) => !played.includes(n)), ...(own.length ? song.notes.filter((n) => n.instrument !== instrument) : [])]
  return { played, backing }
}

export function Highway({ song, instrument, level, onClose, onFinish }: Props) {
  const names = useNoteNames()
  const all = useMessages()
  const m = all.highway
  const hands = useStore((s) => s.hands)
  const offset = useStore((s) => s.offset)
  const { speed, window: tolerance, approach } = levels[level]
  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused'>('ready')
  const [hud, setHud] = useState({ score: 0, combo: 0, multiplier: 1, energy: 0.5, verdict: null as Verdict | null })
  const [road, setRoad] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<Stage>(null)
  const held = useRef(new Map<number, () => void>())
  const heldLanes = useRef(new Set<number>())
  const pads = useRef<HTMLDivElement>(null)
  const cancel = useRef<() => void>(undefined)
  const startAt = useRef(0)
  const starting = useRef(false)

  const secondsPerBeat = 60 / (song.bpm * speed)
  const setup = useMemo(() => {
    const { played, backing } = split(song, instrument)
    const { lanes, placed } = instruments[instrument].arrange(played)
    const laneIndex = new Map(lanes.map((lane, i) => [lane.id, i]))
    const targets = placed
      .map(({ lane, note, pitches, fret }) => {
        const name = note.chord ? chordName(note.chord, names) : noteName(pitches[0], names)
        return {
          time: note.start * secondsPerBeat,
          duration: note.duration * secondsPerBeat,
          lane: laneIndex.get(lane)!,
          finger: instrument === 'piano' ? note.finger : undefined,
          label: fret ? `${name} ${m.fret(fret)}` : name,
          color: colorOf(lanes[laneIndex.get(lane)!].chord ? lanes[laneIndex.get(lane)!].pitch : pitches[0]),
          pitches,
          state: 'pending' as const,
        }
      })
      .sort((a, b) => a.time - b.time)
    const end = endOf(song.notes)
    const beats = Array.from({ length: Math.ceil(end) + 1 }, (_, i) => ({ time: i * secondsPerBeat, strong: i % song.beatsPerBar === 0 }))
    // Songs made in the editor have no fingering.
    const fingered = played.filter((n) => n.finger)
    const hand = instrument === 'piano' && fingered.length ? startingHand(fingered).keys : new Map<number, number>()
    return { game: new RhythmGame(targets, tolerance), lanes, used: new Set(placed.map((p) => p.lane)), hand, fingerOn: new Map([...hand].map(([finger, pitch]) => [pitch, finger])), backing, beats, end, lastTime: Math.max(...targets.map((t) => t.time + t.duration)) }
  }, [song, instrument, names, m, secondsPerBeat, tolerance])
  const { game, lanes, used, hand, fingerOn } = setup
  // A reminder of the position before playing; on a phone the whole hand does not fit over the keys.
  const reminder = phase !== 'playing' && hands !== 'touch'
  const look = instruments[instrument].road

  const songTime = () => now() - outputDelay() - offset - startAt.current
  const finish = useRef(onFinish)
  finish.current = onFinish

  const refresh = (verdict: Verdict) =>
    setHud({ score: game.score, combo: game.combo, multiplier: game.multiplier, energy: game.energy, verdict })

  useEffect(() => {
    player.stop()
    const element = canvas.current!
    stage.current = new Stage(element, look)
    const measure = () => setRoad(roadWidth(element.clientWidth, lanes.length, look))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [lanes.length, look])

  useEffect(() => {
    let frame = 0
    const loop = () => {
      const time = phase === 'ready' ? -approach * 0.35 : songTime()
      if (phase === 'playing') {
        const combo = game.combo
        const energy = game.energy
        game.update(time)
        if (game.combo !== combo || game.energy !== energy) refresh('missed')
        if (time > setup.lastTime + 0.6) {
          cancel.current?.()
          finish.current(game.result())
          return
        }
      }
      stage.current?.draw({ time, approach, lanes, held: heldLanes.current, targets: game.targets, beats: setup.beats, energy: game.energy, combo: game.combo })
      frame = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(frame)
  }, [phase, setup, offset])

  useEffect(() => {
    const onHide = () => document.hidden && pause()
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [phase])

  useEffect(() => () => {
    cancel.current?.()
    void resumeAudio()
  }, [])

  async function start() {
    if (starting.current || !(await unlockAudio())) return
    starting.current = true
    await prepare([...setup.backing, ...split(song, instrument).played])
    // Left the highway, or clicked again, while the sounds were loading.
    if (!canvas.current || cancel.current) return
    const countIn = song.beatsPerBar
    startAt.current = now() + 0.25 + countIn * secondsPerBeat
    cancel.current = schedule([
      ...noteEvents(setup.backing, startAt.current, secondsPerBeat, 0.32),
      ...clickEvents(-countIn, setup.end, startAt.current, secondsPerBeat, song.beatsPerBar),
    ])
    setPhase('playing')
  }

  function pause() {
    if (phase !== 'playing') return
    void pauseAudio()
    setPhase('paused')
  }

  async function resume() {
    await resumeAudio()
    setPhase('playing')
  }

  function press(lane: number) {
    heldLanes.current.add(lane)
    pads.current?.children[lane].setAttribute('data-on', '')
    if (phase !== 'playing') return
    const hit = game.press(lane, songTime())
    held.current.get(lane)?.()
    if (hit) {
      const stops = hit.target.pitches.map((pitch, i) =>
        playNote({ instrument, pitch }, now() + i * instruments[instrument].strum, undefined, 0.75 / Math.sqrt(hit.target.pitches.length)))
      held.current.set(lane, () => stops.forEach((stop) => stop()))
      stage.current?.hit(lane, lanes, hit.target.color, hit.quality === 'perfect')
      refresh(hit.quality)
    } else {
      const { pitch, chord } = lanes[lane]
      held.current.set(lane, playNote({ instrument, pitch, chord }, now(), 0.12, 0.25))
      refresh('off')
    }
  }

  function release(lane: number) {
    heldLanes.current.delete(lane)
    pads.current?.children[lane].removeAttribute('data-on')
    held.current.get(lane)?.()
    held.current.delete(lane)
  }

  useKeys(
    (code) => {
      if (code === 'Escape') return phase === 'playing' ? pause() : onClose(), true
      if (code === 'Space' && phase !== 'playing') return void (phase === 'ready' ? start() : resume()), true
      const lane = lanes.findIndex((l) => l.code === code)
      if (lane < 0) return false
      press(lane)
      return true
    },
    (code) => {
      const lane = lanes.findIndex((l) => l.code === code)
      if (lane >= 0) release(lane)
    },
  )

  return (
    <section className="highway" data-road={look} aria-label={m.label(song.title)}>
      <header className="hud">
        <button className="icon-button" onClick={onClose} aria-label={m.leave}><Icon name="close" />{phase !== 'playing' && <KeyHint>Esc</KeyHint>}</button>
        <div className="hud-title"><strong>{song.title}</strong><span>{all.levels[level].name} · {all.instruments[instrument]}</span></div>
        <output className="hud-score" aria-label={m.score}>{hud.score.toLocaleString(all.number)}</output>
        <div className="multiplier" data-level={hud.multiplier}>
          <strong key={hud.multiplier}>×{hud.multiplier}</strong>
          <i style={{ '--fill': hud.multiplier === 4 ? 1 : (hud.combo % 10) / 10 } as React.CSSProperties} />
        </div>
        <div className="energy" role="meter" aria-label={m.energy} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.energy * 100)}>
          <i style={{ scale: `${hud.energy} 1` }} />
        </div>
        <button className="icon-button" onClick={pause} disabled={phase !== 'playing'} aria-label={m.pause}><Icon name="pause" />{phase === 'playing' && <KeyHint>Esc</KeyHint>}</button>
      </header>
      <div className="road">
        <canvas ref={canvas} />
        {phase === 'playing' && hud.verdict && <p className="verdict" data-verdict={hud.verdict} key={`${hud.score}-${hud.combo}-${hud.verdict}`}>{m.verdict[hud.verdict]}</p>}
        {phase !== 'playing' && (
          <div className="road-cover">
            <h2>{phase === 'ready' ? m.ready : m.paused}</h2>
            <p>{all.levels[level].about} {m.help} {fingerOn.size > 0 && hands !== 'touch' && m.fingers}</p>
            {reminder && look === 'strings' && <div className="ghost"><Keyboard lanes={lanes} used={used} /></div>}
            <div className="row">
              <button className="primary" autoFocus onClick={phase === 'ready' ? start : resume}><Icon name="play" />{phase === 'ready' ? m.start : m.resume}<KeyHint>{all.space}</KeyHint></button>
              {phase === 'paused' && <button className="secondary" onClick={onClose}>{m.exit}<KeyHint>Esc</KeyHint></button>}
            </div>
            <label className="offset">
              {m.offset} <output>{Math.round(offset * 1000)} ms</output>
              <input type="range" min={-200} max={300} step={5} value={Math.round(offset * 1000)} onChange={(e) => setState({ offset: Number(e.target.value) / 1000 })} />
            </label>
          </div>
        )}
      </div>
      <div className="pads" ref={pads} style={{ width: road }}>
        {lanes.map((lane, i) => (
          <button
            key={lane.id}
            tabIndex={-1}
            className={look === 'keys' ? `key ${isBlack(lane.pitch) ? 'black' : 'white'}` : 'pad'}
            style={{ '--note': colorOf(lane.pitch), left: `${lane.left * 100}%`, width: `${lane.width * 100}%` } as React.CSSProperties}
            onPointerDown={() => press(i)}
            onPointerUp={() => release(i)}
            onPointerCancel={() => release(i)}
            onPointerLeave={() => heldLanes.current.has(i) && release(i)}
          >
            {fingerOn.has(lane.pitch) && <b className="finger" style={{ '--note': colorOf(lane.pitch) } as React.CSSProperties}>{fingerOn.get(lane.pitch)}</b>}
            <kbd>{lane.keyLabel}</kbd>
            <span className="key-name">{lane.chord ? chordName(lane.chord, names) : noteName(lane.pitch, names)}</span>
          </button>
        ))}
        {reminder && hand.size > 0 && (
          <svg className="ghost" viewBox="0 0 1000 400">
            <Hand side="right" unit={80} top={0} tips={new Map([...hand].map(([finger, pitch]) => {
              const lane = lanes.find((l) => l.pitch === pitch)!
              return [finger, { x: (lane.left + lane.width / 2) * 1000, y: 0, label: String(finger), color: colorOf(pitch) }]
            }))} />
          </svg>
        )}
      </div>
    </section>
  )
}
