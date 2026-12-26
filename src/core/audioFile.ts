const BLOCK = 1152 * 100

/** The encoder is only downloaded when someone asks for a file. */
export async function encodeMp3(audio: AudioBuffer): Promise<Blob> {
  const { Mp3Encoder } = await import('@breezystack/lamejs')
  const encoder = new Mp3Encoder(2, audio.sampleRate, 192)
  const [left, right] = [0, 1].map((channel) => toInt16(audio.getChannelData(channel)))
  const parts: BlobPart[] = []
  for (let i = 0; i < left.length; i += BLOCK) {
    parts.push(new Uint8Array(encoder.encodeBuffer(left.subarray(i, i + BLOCK), right.subarray(i, i + BLOCK))))
    // Lets the page breathe, so the music and the screen do not freeze.
    await new Promise((done) => setTimeout(done))
  }
  parts.push(new Uint8Array(encoder.flush()))
  return new Blob(parts, { type: 'audio/mpeg' })
}

/** Samples from -1 to 1 as whole numbers. Louder peaks are flattened, as the speakers do. */
export const toInt16 = (samples: Float32Array) => Int16Array.from(samples, (v) => Math.max(-1, Math.min(1, v)) * 32767)

/** Uncompressed 16-bit stereo: a 44-byte header and the samples, left and right in turns. */
export function encodeWav(audio: Pick<AudioBuffer, 'sampleRate' | 'getChannelData'>): Blob {
  const [left, right] = [0, 1].map((channel) => toInt16(audio.getChannelData(channel)))
  const size = left.length * 4
  const view = new DataView(new ArrayBuffer(44 + size))
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + size, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 2, true)
  view.setUint32(24, audio.sampleRate, true)
  view.setUint32(28, audio.sampleRate * 4, true)
  view.setUint16(32, 4, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, size, true)
  for (let i = 0; i < left.length; i++) {
    view.setInt16(44 + i * 4, left[i], true)
    view.setInt16(46 + i * 4, right[i], true)
  }
  return new Blob([view], { type: 'audio/wav' })
}
