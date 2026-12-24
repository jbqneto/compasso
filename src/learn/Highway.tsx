import { useEffect, useMemo, useRef, useState } from 'react'
import { clickEvents, now, noteEvents, outputDelay, pauseAudio, playNote, player, prepare, resumeAudio, schedule, unlockAudio } from '../core/audio'
import { chordName, colorOf, endOf, noteName, type InstrumentId, type Song } from '../core/music'
import { RhythmGame, type Result } from '../core/rhythmGame'
import { setState, useStore } from '../core/store'
import { instruments } from '../instruments'
import { useKeys } from '../instruments/useKeys'
import { Icon } from '../ui/Icon'
import { levels, type LevelId } from './levels'
import { roadWidth, Stage } from './stage'

interface Props {
  song: Song
  instrument: InstrumentId
  level: LevelId
  onClose: () => void
  onFinish: (result: Result) => void
}

/** Separa o que a pessoa toca do que fica de acompanhamento. */
function split(song: Song, instrument: InstrumentId) {
  const own = song.notes.filter((n) => n.instrument === instrument)
  const mine = own.length ? own : song.notes.map((n) => ({ ...n, instrument }))
  const melody = mine.filter((n) => !n.chord)
  const played = melody.length ? melody : mine
  const backing = [...mine.filter((n) => !played.includes(n)), ...(own.length ? song.notes.filter((n) => n.instrument !== instrument) : [])]
  return { played, backing }
}

export function Highway({ song, instrument, level, onClose, onFinish }: Props) {
  const notation = useStore((s) => s.notation)
  const offset = useStore((s) => s.offset)
  const { speed, window: tolerance, approach } = levels[level]
  const [phase, setPhase] = useState<'pronto' | 'tocando' | 'pausado'>('pronto')
  const [hud, setHud] = useState({ score: 0, combo: 0, multiplier: 1, energy: 0.5, word: '' })
  const [road, setRoad] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<Stage>(null)
  const held = useRef(new Map<number, () => void>())
  const heldLanes = useRef(new Set<number>())
  const cancel = useRef<() => void>(undefined)
  const startAt = useRef(0)
  const starting = useRef(false)

  const secondsPerBeat = 60 / (song.bpm * speed)
  const setup = useMemo(() => {
    const { played, backing } = split(song, instrument)
    const { lanes, placed } = instruments[instrument].arrange(played)
    const laneIndex = new Map(lanes.map((lane, i) => [lane.id, i]))
    const targets = placed
      .map(({ lane, note, pitches, detail }) => {
        const name = note.chord ? chordName(note.chord, notation) : noteName(pitches[0], notation)
        return {
          time: note.start * secondsPerBeat,
          duration: note.duration * secondsPerBeat,
          lane: laneIndex.get(lane)!,
          label: detail && detail !== 'solta' ? `${name} ${detail.replace('casa ', '')}ª` : name,
          color: colorOf(lanes[laneIndex.get(lane)!].chord ? lanes[laneIndex.get(lane)!].pitch : pitches[0]),
          pitches,
          state: 'pending' as const,
        }
      })
      .sort((a, b) => a.time - b.time)
    const end = endOf(song.notes)
    const beats = Array.from({ length: Math.ceil(end) + 1 }, (_, i) => ({ time: i * secondsPerBeat, strong: i % song.beatsPerBar === 0 }))
    return { game: new RhythmGame(targets, tolerance), lanes, backing, beats, end, lastTime: Math.max(...targets.map((t) => t.time + t.duration)) }
  }, [song, instrument, notation, secondsPerBeat, tolerance])
  const { game, lanes } = setup

  const songTime = () => now() - outputDelay() - offset - startAt.current
  const finish = useRef(onFinish)
  finish.current = onFinish

  const refresh = (word?: string) =>
    setHud((old) => ({ score: game.score, combo: game.combo, multiplier: game.multiplier, energy: game.energy, word: word ?? old.word }))

  useEffect(() => {
    player.stop()
    const element = canvas.current!
    stage.current = new Stage(element)
    const measure = () => setRoad(roadWidth(element.clientWidth, lanes.length))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [lanes.length])

  useEffect(() => {
    let frame = 0
    const loop = () => {
      const time = phase === 'pronto' ? -approach * 0.35 : songTime()
      if (phase === 'tocando') {
        const combo = game.combo
        const energy = game.energy
        game.update(time)
        if (game.combo !== combo || game.energy !== energy) refresh('perdeu')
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
    // Saiu da pista, ou clicou de novo, enquanto os sons carregavam.
    if (!canvas.current || cancel.current) return
    const countIn = song.beatsPerBar
    startAt.current = now() + 0.25 + countIn * secondsPerBeat
    cancel.current = schedule([
      ...noteEvents(setup.backing, startAt.current, secondsPerBeat, 0.32),
      ...clickEvents(-countIn, setup.end, startAt.current, secondsPerBeat, song.beatsPerBar),
    ])
    setPhase('tocando')
  }

  function pause() {
    if (phase !== 'tocando') return
    void pauseAudio()
    setPhase('pausado')
  }

  async function resume() {
    await resumeAudio()
    setPhase('tocando')
  }

  function press(lane: number) {
    heldLanes.current.add(lane)
    if (phase !== 'tocando') return
    const hit = game.press(lane, songTime())
    held.current.get(lane)?.()
    if (hit) {
      const stops = hit.target.pitches.map((pitch, i) =>
        playNote({ instrument, pitch }, now() + i * instruments[instrument].strum, undefined, 0.75 / Math.sqrt(hit.target.pitches.length)))
      held.current.set(lane, () => stops.forEach((stop) => stop()))
      stage.current?.hit(lane, lanes.length, hit.target.color, hit.quality === 'perfeito')
      refresh(hit.quality)
    } else {
      const { pitch, chord } = lanes[lane]
      held.current.set(lane, playNote({ instrument, pitch, chord }, now(), 0.12, 0.25))
      refresh('fora do tempo')
    }
  }

  function release(lane: number) {
    heldLanes.current.delete(lane)
    held.current.get(lane)?.()
    held.current.delete(lane)
  }

  useKeys(
    (code) => {
      if (code === 'Escape') return phase === 'tocando' ? pause() : onClose(), true
      if (code === 'Space' && phase !== 'tocando') return void (phase === 'pronto' ? start() : resume()), true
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
    <section className="highway" aria-label={`Pista: ${song.title}`}>
      <header className="hud">
        <button className="icon-button" onClick={onClose} aria-label="Sair da pista"><Icon name="close" /></button>
        <div className="hud-title"><strong>{song.title}</strong><span>{levels[level].name} · {instruments[instrument].name}</span></div>
        <output className="hud-score" aria-label="Pontos">{hud.score.toLocaleString('pt-BR')}</output>
        <div className="multiplier" data-level={hud.multiplier}>
          <strong key={hud.multiplier}>×{hud.multiplier}</strong>
          <i style={{ '--fill': hud.multiplier === 4 ? 1 : (hud.combo % 10) / 10 } as React.CSSProperties} />
        </div>
        <div className="energy" role="meter" aria-label="Energia" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.energy * 100)}>
          <i style={{ scale: `${hud.energy} 1` }} />
        </div>
        <button className="icon-button" onClick={pause} disabled={phase !== 'tocando'} aria-label="Pausar"><Icon name="pause" /></button>
      </header>
      <div className="road">
        <canvas ref={canvas} />
        {phase === 'tocando' && hud.word && <p className="verdict" data-word={hud.word} key={`${hud.score}-${hud.combo}-${hud.word}`}>{hud.word}</p>}
        {phase !== 'tocando' && (
          <div className="road-cover">
            <h2>{phase === 'pronto' ? 'Toque quando a nota chegar na linha' : 'Pausado'}</h2>
            <p>{levels[level].about} Use as teclas indicadas embaixo de cada pista, ou toque nelas.</p>
            <div className="row">
              <button className="primary" autoFocus onClick={phase === 'pronto' ? start : resume}><Icon name="play" />{phase === 'pronto' ? 'Começar' : 'Continuar'}</button>
              {phase === 'pausado' && <button className="secondary" onClick={onClose}>Sair</button>}
            </div>
            <label className="offset">
              Ajuste de atraso do som <output>{Math.round(offset * 1000)} ms</output>
              <input type="range" min={-200} max={300} step={5} value={Math.round(offset * 1000)} onChange={(e) => setState({ offset: Number(e.target.value) / 1000 })} />
            </label>
          </div>
        )}
      </div>
      <div className="pads" style={{ width: road }}>
        {lanes.map((lane, i) => (
          <button
            key={lane.id}
            style={{ '--note': colorOf(lane.pitch) } as React.CSSProperties}
            onPointerDown={() => press(i)}
            onPointerUp={() => release(i)}
            onPointerCancel={() => release(i)}
            onPointerLeave={() => heldLanes.current.has(i) && release(i)}
          >
            <kbd>{lane.keyLabel}</kbd>
            <span>{lane.chord ? chordName(lane.chord, notation) : noteName(lane.pitch, notation)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
