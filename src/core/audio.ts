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
  output = mixer(context)
  return context
}

/** Room and volume, the same for the speakers and for the audio file. Returns where the notes connect. */
function mixer(context: BaseAudioContext): AudioNode {
  const compressor = new DynamicsCompressorNode(context, { threshold: -16, ratio: 5, release: 0.2 })
  const room = new ConvolverNode(context, { buffer: roomImpulse(context) })
  const master = new GainNode(context, { gain: 0.8 })
  master.connect(compressor).connect(context.destination)
  master.connect(room).connect(new GainNode(context, { gain: 0.22 })).connect(compressor)
  return master
}

function roomImpulse(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 1.3)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4 * 0.35
  }
  return buffer
}

/** Tries to unlock sound. Without a previous click, the browser leaves the promise pending. */
export async function unlockAudio(): Promise<boolean> {
  const ctx = audio()
  if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((done) => setTimeout(done, 300))])
  return (ctx.state as string) === 'running'
}

export const now = () => audio().currentTime
/** Delay between scheduling a sound and hearing it. */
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

/** Gets the sounds ready ahead of time, so the first note is not late. */
export async function prepare(notes: Pick<Note, 'instrument' | 'pitch' | 'chord'>[]) {
  await recordingsReady()
  for (const { instrument, ...press } of notes)
    for (const pitch of instruments[instrument].voicing(press)) if (!recordingFor(instrument, pitch)) bufferFor(instrument, pitch)
}

export function playPitch(id: InstrumentId, pitch: number, when = now(), duration = Infinity, volume = 0.6, velocity = 1, ctx: BaseAudioContext = audio(), to = output): Stop {
  const recording = recordingFor(id, pitch)
  const source = new AudioBufferSourceNode(ctx, { buffer: recording?.buffer ?? bufferFor(id, pitch), playbackRate: recording?.rate ?? 1 })
  const gain = new GainNode(ctx, { gain: volume })
  // A softer touch is also darker, not only quieter.
  const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: Math.min(18000, 700 * 26 ** velocity * (1 + pitch / 128)) })
  source.connect(tone).connect(gain).connect(to)
  source.start(when)
  const release = (at: number) => {
    gain.gain.setTargetAtTime(0, at, instruments[id].release)
    source.stop(at + instruments[id].release * 8)
  }
  if (duration !== Infinity) release(when + duration)
  return () => {
    // A scheduled note that has not started is cancelled; the others fade out.
    if (ctx.currentTime < when) source.stop()
    else {
      gain.gain.cancelScheduledValues(ctx.currentTime)
      release(ctx.currentTime)
    }
  }
}

/** Plays a note or a chord the way each instrument does (the guitar strums lightly). */
export function playNote(note: Pick<Note, 'instrument' | 'pitch' | 'chord'>, when = now(), duration = Infinity, volume = 0.6, velocity = 1, ctx: BaseAudioContext = audio(), to = output): Stop {
  const { voicing, strum } = instruments[note.instrument]
  const pitches = voicing(note)
  const level = volume / Math.sqrt(pitches.length)
  const stops = pitches.map((pitch, i) => playPitch(note.instrument, pitch, when + i * strum, duration, level, velocity, ctx, to))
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

/** Schedules events shortly ahead on the audio clock, so the rhythm does not depend on the screen. */
export function schedule(events: Event[]): Stop {
  const queue = events.toSorted((a, b) => a.time - b.time)
  const active: { time: number; stop: Stop }[] = []
  const tick = () => {
    // 1.2 s ahead: background tabs only wake up once per second.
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

/** The whole song as heard on play, computed at once instead of in real time. */
export async function renderSong(song: Song): Promise<AudioBuffer> {
  await prepare(song.notes)
  const secondsPerBeat = 60 / song.bpm
  const rate = 44100
  // The last note still fades and echoes in the room.
  // shortcut: the whole song stays in memory (about 20 MB per minute), render it in pieces if songs get close to an hour.
  const offline = new OfflineAudioContext(2, Math.ceil((endOf(song.notes) * secondsPerBeat + 2.5) * rate), rate)
  const to = mixer(offline)
  const add = (from: number, until: number) => {
    for (const note of song.notes) {
      const time = note.start * secondsPerBeat
      if (time >= from && time < until) playNote(note, time, note.duration * secondsPerBeat, undefined, undefined, offline, to)
    }
  }
  // Every connected note costs time from the first second on, so they join shortly before they sound.
  // Firefox cannot pause an offline context: there they all join at the start, which is slower.
  const step = 'suspend' in offline ? 2 : Infinity
  add(0, step)
  for (let at = step; at < offline.length / rate; at += step)
    void offline.suspend(at - 0.1).then(() => {
      add(at, at + step)
      return offline.resume()
    })
  return offline.startRendering()
}

/** Playback of the open song. Only one plays at a time. */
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
    // Someone stopped or played another song while the sounds were loading.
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

  /** Beat the person is hearing right now. */
  beat = () => (now() - outputDelay() - this.startAt) / this.secondsPerBeat

  private setPlaying(playing: boolean) {
    this.playing = playing
    this.listeners.forEach((notify) => notify())
  }
}

export const player = new Player()
