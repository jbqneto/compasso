import { instruments } from '../instruments'
import { endOf, type InstrumentId, type Note, type Song } from './music'
import { recordingFor, recordingsReady } from './recordings'

type Stop = () => void

let context: AudioContext | undefined
let output: AudioNode
const buffers = new Map<string, AudioBuffer>()

function audio(): AudioContext {
  if (context) return context
  context = new AudioContext({ latencyHint: 'interactive' })
  const compressor = new DynamicsCompressorNode(context, { threshold: -16, ratio: 5, release: 0.2 })
  const room = new ConvolverNode(context, { buffer: roomImpulse(context) })
  const master = new GainNode(context, { gain: 0.8 })
  master.connect(compressor).connect(context.destination)
  master.connect(room).connect(new GainNode(context, { gain: 0.22 })).connect(compressor)
  output = master
  return context
}

function roomImpulse(ctx: AudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 1.3)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4 * 0.35
  }
  return buffer
}

/** Tenta liberar o som. Sem um clique anterior, o navegador deixa a promessa pendente. */
export async function unlockAudio(): Promise<boolean> {
  const ctx = audio()
  if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((done) => setTimeout(done, 300))])
  return (ctx.state as string) === 'running'
}

export const now = () => audio().currentTime
/** Atraso entre agendar um som e ele sair na caixa. */
export const outputDelay = () => audio().outputLatency || audio().baseLatency || 0
export const pauseAudio = () => audio().suspend()
export const resumeAudio = () => audio().resume()

function bufferFor(id: InstrumentId, pitch: number): AudioBuffer {
  const key = `${id}${pitch}`
  let buffer = buffers.get(key)
  if (!buffer) {
    const ctx = audio()
    const samples = instruments[id].synthesize(pitch, ctx.sampleRate)
    buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.copyToChannel(samples, 0)
    buffers.set(key, buffer)
  }
  return buffer
}

/** Deixa os sons prontos antes da hora, para a primeira nota não atrasar. */
export async function prepare(notes: Pick<Note, 'instrument' | 'pitch' | 'chord'>[]) {
  await recordingsReady()
  for (const { instrument, ...press } of notes)
    for (const pitch of instruments[instrument].voicing(press)) if (!recordingFor(instrument, pitch)) bufferFor(instrument, pitch)
}

export function playPitch(id: InstrumentId, pitch: number, when = now(), duration = Infinity, volume = 0.6): Stop {
  const ctx = audio()
  const recording = recordingFor(id, pitch)
  const source = new AudioBufferSourceNode(ctx, { buffer: recording?.buffer ?? bufferFor(id, pitch), playbackRate: recording?.rate ?? 1 })
  const gain = new GainNode(ctx, { gain: volume })
  source.connect(gain).connect(output)
  source.start(when)
  const release = (at: number) => {
    gain.gain.setTargetAtTime(0, at, instruments[id].release)
    source.stop(at + instruments[id].release * 8)
  }
  if (duration !== Infinity) release(when + duration)
  return () => {
    // Uma nota agendada que ainda não começou é cancelada; as outras abafam.
    if (ctx.currentTime < when) source.stop()
    else {
      gain.gain.cancelScheduledValues(ctx.currentTime)
      release(ctx.currentTime)
    }
  }
}

/** Toca uma nota ou um acorde, com o jeito de cada instrumento (o violão arpeja de leve). */
export function playNote(note: Pick<Note, 'instrument' | 'pitch' | 'chord'>, when = now(), duration = Infinity, volume = 0.6): Stop {
  const { voicing, strum } = instruments[note.instrument]
  const pitches = voicing(note)
  const level = volume / Math.sqrt(pitches.length)
  const stops = pitches.map((pitch, i) => playPitch(note.instrument, pitch, when + i * strum, duration, level))
  return () => stops.forEach((stop) => stop())
}

export function click(when: number, accent: boolean): Stop {
  const ctx = audio()
  const oscillator = new OscillatorNode(ctx, { frequency: accent ? 1760 : 1175 })
  const gain = new GainNode(ctx, { gain: 0 })
  gain.gain.setValueAtTime(accent ? 0.16 : 0.09, when)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.06)
  oscillator.connect(gain).connect(output)
  oscillator.start(when)
  oscillator.stop(when + 0.07)
  return () => oscillator.stop()
}

interface Event { time: number; start: () => Stop }

/** Agenda eventos pouco antes da hora, no relógio do áudio, para o ritmo não depender da tela. */
export function schedule(events: Event[]): Stop {
  const queue = events.toSorted((a, b) => a.time - b.time)
  const active: { time: number; stop: Stop }[] = []
  const tick = () => {
    // 1,2 s à frente: abas em segundo plano só acordam uma vez por segundo.
    while (queue.length && queue[0].time < now() + 1.2) {
      const event = queue.shift()!
      active.push({ time: event.time, stop: event.start() })
    }
    while (active.length && active[0].time < now() - 20) active.shift()
  }
  tick()
  const timer = setInterval(tick, 100)
  return () => {
    clearInterval(timer)
    active.forEach(({ stop }) => stop())
  }
}

export const noteEvents = (notes: Note[], startAt: number, secondsPerBeat: number, volume?: number): Event[] =>
  notes.map((note) => {
    const time = startAt + note.start * secondsPerBeat
    return { time, start: () => playNote(note, time, note.duration * secondsPerBeat, volume) }
  })

export const clickEvents = (from: number, to: number, startAt: number, secondsPerBeat: number, beatsPerBar: number): Event[] =>
  Array.from({ length: Math.max(0, Math.ceil(to) - from) }, (_, i) => {
    const beat = from + i
    const time = startAt + beat * secondsPerBeat
    return { time, start: () => click(time, beat % beatsPerBar === 0) }
  })

/** Reprodução da música aberta. Só uma toca por vez. */
class Player {
  private cancel?: Stop
  private endTimer = 0
  private turn = 0
  private startAt = 0
  private secondsPerBeat = 1
  private listeners = new Set<Stop>()
  playing = false

  subscribe = (listener: Stop) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async play(song: Song, from = 0, options: { metronome?: boolean; openEnd?: boolean } = {}): Promise<boolean> {
    this.stop()
    const turn = this.turn
    if (!(await unlockAudio())) return false
    const notes = song.notes.filter((n) => n.start >= from)
    await prepare(notes)
    // Alguém parou ou tocou outra música enquanto os sons carregavam.
    if (turn !== this.turn) return true
    this.secondsPerBeat = 60 / song.bpm
    const leadIn = options.openEnd ? song.beatsPerBar * this.secondsPerBeat : 0
    this.startAt = now() + 0.12 + leadIn - from * this.secondsPerBeat
    const end = Math.max(endOf(notes), from)
    const clicks = options.metronome || options.openEnd
      ? clickEvents(from - (options.openEnd ? song.beatsPerBar : 0), options.openEnd ? from + 512 : end, this.startAt, this.secondsPerBeat, song.beatsPerBar)
      : []
    this.cancel = schedule([...noteEvents(notes, this.startAt, this.secondsPerBeat), ...clicks])
    if (!options.openEnd) this.endTimer = window.setInterval(() => this.beat() > end + 0.5 && this.stop(), 100)
    this.setPlaying(true)
    return true
  }

  stop() {
    this.turn++
    this.cancel?.()
    this.cancel = undefined
    clearInterval(this.endTimer)
    if (this.playing) this.setPlaying(false)
  }

  /** Batida que a pessoa está ouvindo agora. */
  beat = () => (now() - outputDelay() - this.startAt) / this.secondsPerBeat

  private setPlaying(playing: boolean) {
    this.playing = playing
    this.listeners.forEach((notify) => notify())
  }
}

export const player = new Player()
