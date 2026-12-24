export const frequency = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12)

/** Sum of harmonics slightly detuned from each other, like the piano's double strings. */
export function pianoTone(pitch: number, sampleRate: number): Float32Array<ArrayBuffer> {
  const f0 = frequency(pitch)
  const seconds = Math.min(5, Math.max(1.2, 5.5 - (pitch - 36) / 14))
  const out = new Float32Array(Math.floor(seconds * sampleRate))
  const inharmonicity = 0.00012 * 2 ** ((pitch - 60) / 14)
  for (let n = 1; n <= 14; n++) {
    const partial = f0 * n * Math.sqrt(1 + inharmonicity * n * n)
    if (partial > sampleRate * 0.42) break
    // The hammer strikes at 1/8 of the string and weakens harmonics that are multiples of 8.
    const level = (Math.abs(Math.sin((n * Math.PI) / 8)) + 0.08) / n ** (1.15 + (pitch - 60) / 90)
    const decay = (0.55 + (pitch - 36) / 38) * (1 + n * 0.28)
    for (const detune of [0.9997, 1.0003]) {
      const w = (2 * Math.PI * partial * detune) / sampleRate
      const k = 2 * Math.cos(w)
      let previous = -Math.sin(w)
      let current = 0
      let fast = level * 0.6
      let slow = level * 0.4
      const fastStep = Math.exp((-decay * 2.4) / sampleRate)
      const slowStep = Math.exp((-decay * 0.7) / sampleRate)
      for (let i = 0; i < out.length; i++) {
        out[i] += current * (fast + slow)
        const next = k * current - previous
        previous = current
        current = next
        fast *= fastStep
        slow *= slowStep
      }
    }
  }
  const thump = Math.floor(sampleRate * 0.018)
  for (let i = 0; i < thump; i++) out[i] += (Math.random() * 2 - 1) * 0.12 * (1 - i / thump) ** 3
  return finish(out, sampleRate)
}

/** Karplus-Strong: a short noise burst circulates in a delay line and becomes a plucked string. */
export function guitarTone(pitch: number, sampleRate: number): Float32Array<ArrayBuffer> {
  const period = sampleRate / frequency(pitch)
  // Averaging two samples delays by 0.5; the all-pass filter fixes the remaining fraction.
  const size = Math.floor(period - 0.6)
  const fraction = period - 0.5 - size
  const allpass = (1 - fraction) / (1 + fraction)
  const line = pluck(size)
  const out = new Float32Array(Math.floor(sampleRate * 3.5))
  const loss = 0.5 ** (1 / (frequency(pitch) * (1.5 - (pitch - 40) / 60)))
  let last = 0
  let input = 0
  let output = 0
  for (let i = 0, p = 0; i < out.length; i++, p = (p + 1) % size) {
    const sample = line[p]
    out[i] = sample
    const average = (sample + last) * 0.5 * loss
    last = sample
    output = allpass * (average - output) + input
    input = average
    line[p] = output
  }
  return finish(body(out, sampleRate), sampleRate)
}

function pluck(size: number): Float32Array {
  const noise = new Float32Array(size)
  let smooth = 0
  for (let i = 0; i < size; i++) noise[i] = smooth += (Math.random() * 2 - 1 - smooth) * 0.55
  // Finger position on the string: subtracting a shifted copy removes the metallic sound.
  const position = Math.max(1, Math.floor(size * 0.18))
  const shaped = noise.map((v, i) => v - noise[(i + size - position) % size])
  const mean = shaped.reduce((a, b) => a + b, 0) / size
  return shaped.map((v) => v - mean)
}

/** Resonances of the guitar body. */
function body(input: Float32Array<ArrayBuffer>, sampleRate: number) {
  const out = input.slice()
  for (const [f, gain] of [[105, 0.05], [205, 0.04], [400, 0.025]]) {
    const r = Math.exp((-Math.PI * 22) / sampleRate)
    const k = 2 * r * Math.cos((2 * Math.PI * f) / sampleRate)
    let y1 = 0
    let y2 = 0
    for (let i = 0; i < input.length; i++) {
      const y = input[i] * gain + k * y1 - r * r * y2
      y2 = y1
      y1 = y
      out[i] += y
    }
  }
  return out
}

function finish(out: Float32Array<ArrayBuffer>, sampleRate: number) {
  let peak = 0
  for (const v of out) peak = Math.max(peak, Math.abs(v))
  const attack = sampleRate * 0.002
  const fade = sampleRate * 0.15
  for (let i = 0; i < out.length; i++)
    out[i] *= (0.9 / (peak || 1)) * Math.min(1, i / attack, (out.length - i) / fade)
  return out
}
