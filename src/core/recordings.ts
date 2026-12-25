import { instruments } from '../instruments'
import { parsePitch, type InstrumentId } from './music'

const MAX_SECONDS = 8
const recorded = new Map<InstrumentId, Map<number, AudioBuffer>>()

/** Downloads the recordings. An instrument only uses them once all of its own have arrived, so timbres never mix. */
async function load(id: InstrumentId) {
  const decoder = new OfflineAudioContext(1, 1, 48000)
  const notes = await Promise.all(instruments[id].recordings.map(async (name) => {
    const response = await fetch(`${import.meta.env.BASE_URL}sounds/${id}/${name.replace('#', 's')}.mp3`)
    if (!response.ok) throw new Error(`Missing recording: ${name}`)
    return [parsePitch(name), trim(await decoder.decodeAudioData(await response.arrayBuffer()))] as const
  }))
  recorded.set(id, new Map(notes))
}

/** Removes the leading silence, which would delay the note, and evens out the volume across recordings. */
function trim(source: AudioBuffer): AudioBuffer {
  const { sampleRate } = source
  const channels = Array.from({ length: source.numberOfChannels }, (_, i) => source.getChannelData(i))
  let peak = 0
  for (const data of channels) for (const v of data) peak = Math.max(peak, Math.abs(v))
  const attack = Math.floor(sampleRate * 0.003)
  const from = Math.max(0, Math.min(...channels.map((data) => data.findIndex((v) => Math.abs(v) > peak * 0.1)).filter((i) => i >= 0)) - attack)
  const length = Math.min(source.length - from, MAX_SECONDS * sampleRate)
  const fade = Math.min(length, sampleRate * 0.15)
  const buffer = new AudioBuffer({ length, sampleRate, numberOfChannels: channels.length })
  channels.forEach((data, channel) => {
    const out = data.slice(from, from + length)
    for (let i = 0; i < length; i++) out[i] *= (0.9 / (peak || 1)) * Math.min(1, i / attack, (length - i) / fade)
    buffer.copyToChannel(out, channel)
  })
  return buffer
}

let loading: Promise<unknown> | undefined

/** Waits up to 3 s for the recordings. Without them, the synthesized sound takes over. */
export function recordingsReady(): Promise<unknown> {
  loading ??= Promise.allSettled((Object.keys(instruments) as InstrumentId[]).map((id) =>
    load(id).catch((error: Error) => console.warn(`${id}: using synthesized sound.`, error.message))))
  return Promise.race([loading, new Promise((done) => setTimeout(done, 3000))])
}

export const nearest = (pitch: number, roots: Iterable<number>) =>
  [...roots].reduce((best, root) => (Math.abs(root - pitch) < Math.abs(best - pitch) ? root : best))

/** The nearest recording and the playback rate that takes it to the requested pitch. */
export function recordingFor(id: InstrumentId, pitch: number): { buffer: AudioBuffer; rate: number } | null {
  const notes = recorded.get(id)
  if (!notes) return null
  const root = nearest(pitch, notes.keys())
  return { buffer: notes.get(root)!, rate: 2 ** ((pitch - root) / 12) }
}
