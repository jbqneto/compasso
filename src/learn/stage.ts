import { colorOf, isBlack } from '../core/music'
import type { Target } from '../core/rhythmGame'
import type { Instrument, Lane } from '../instruments/instrument'

interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Ring { lane: number; life: number; color: string; big: boolean }

export interface Frame {
  time: number
  approach: number
  lanes: Lane[]
  held: ReadonlySet<number>
  targets: Target[]
  beats: { time: number; strong: boolean }[]
  energy: number
  combo: number
}

const DEPTH = 3.4

export type Road = Instrument['road']

export const roadWidth = (width: number, lanes: number, road: Road) =>
  road === 'keys' ? Math.min(width, 1080) : Math.min(width - 24, Math.max(320, lanes * 112))

/** Draws the highway: flat over the piano keys, in perspective along the guitar neck. Knows nothing about rules or sound. */
export class Stage {
  private sparks: Spark[] = []
  private rings: Ring[] = []
  private last = performance.now()
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private readonly canvas: HTMLCanvasElement, private readonly road: Road) {}

  hit(index: number, lanes: Lane[], color: string, perfect: boolean) {
    this.rings.push({ lane: index, life: 1, color, big: perfect })
    if (this.calm) return
    const { clientWidth: w, clientHeight: h } = this.canvas
    const road = roadWidth(w, lanes.length, this.road)
    const { left, width } = lanes[index]
    const x = w / 2 + (left + width / 2 - 0.5) * road
    for (let i = 0; i < (perfect ? 22 : 10); i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9
      const speed = 160 + Math.random() * 380
      this.sparks.push({ x, y: h - (this.road === 'keys' ? 4 : 26), vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color })
    }
  }

  draw(frame: Frame) {
    const { canvas } = this
    const ratio = Math.min(2, devicePixelRatio)
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
    }
    const c = canvas.getContext('2d')!
    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    c.clearRect(0, 0, w, h)
    const elapsed = Math.min(0.05, (performance.now() - this.last) / 1000)
    this.last = performance.now()

    const flat = this.road === 'keys'
    const road = roadWidth(w, frame.lanes.length, this.road)
    const hitY = h - (flat ? 4 : 26)
    const near = 1 / (1 + DEPTH)
    const horizon = (h * 0.04 - hitY * near) / (1 - near)
    // Without perspective, only the height changes with time.
    const scale = (time: number) => (flat ? 1 : 1 / Math.max(0.6, 1 + ((time - frame.time) / frame.approach) * DEPTH))
    const y = (time: number) => (flat ? hitY * (1 - (time - frame.time) / frame.approach) : horizon + (hitY - horizon) * scale(time))
    const x = (at: number, s: number) => w / 2 + (at - 0.5) * road * s
    const far = frame.time + frame.approach
    const close = flat ? frame.time : frame.time - (frame.approach * 0.107) / DEPTH
    const strip = (from: number, to: number, t0: number, t1: number) => {
      const [s0, s1] = [scale(t0), scale(t1)]
      c.beginPath()
      c.moveTo(x(from, s0), y(t0))
      c.lineTo(x(to, s0), y(t0))
      c.lineTo(x(to, s1), flat && t1 === close ? h : y(t1))
      c.lineTo(x(from, s1), flat && t1 === close ? h : y(t1))
      c.closePath()
    }
    const line = (at: number, color: string | CanvasGradient, width: number) => {
      c.strokeStyle = color
      c.lineWidth = width
      c.beginPath()
      c.moveTo(x(at, scale(far)), y(far))
      c.lineTo(x(at, scale(close)), flat ? h : y(close))
      c.stroke()
    }
    const fade = (color: string) => {
      const gradient = c.createLinearGradient(0, y(far), 0, hitY)
      gradient.addColorStop(0, `${color}00`)
      gradient.addColorStop(flat ? 0 : 0.35, color)
      return gradient
    }

    c.fillStyle = flat ? '#1b100c' : fade('#2b1610')
    strip(0, 1, far, close)
    c.fill()
    if (flat) {
      // The road continues the keyboard: darker under the black keys, a line at every C.
      for (const { pitch, left, width } of frame.lanes) {
        c.fillStyle = '#0f0806'
        if (isBlack(pitch)) c.fillRect(x(left, 1), 0, width * road, h)
        else line(left, pitch % 12 === 0 ? 'rgba(255,241,220,.3)' : 'rgba(255,241,220,.07)', 1)
      }
    }

    frame.lanes.forEach(({ pitch, left, width }, i) => {
      if (!frame.held.has(i)) return
      const beam = c.createLinearGradient(0, hitY, 0, h * 0.25)
      beam.addColorStop(0, `${colorOf(pitch)}88`)
      beam.addColorStop(1, `${colorOf(pitch)}00`)
      c.fillStyle = beam
      strip(left, left + width, far, close)
      c.fill()
    })

    for (const beat of frame.beats) {
      if (beat.time < frame.time - 0.1 || beat.time > far) continue
      const s = scale(beat.time)
      // On the neck, beats are its metal frets.
      c.strokeStyle = flat ? `rgba(255,241,220,${beat.strong ? 0.26 : 0.09})` : `rgba(226,196,140,${(beat.strong ? 0.95 : 0.4) * s})`
      c.lineWidth = flat ? 1 : (beat.strong ? 6 : 3) * s
      c.beginPath()
      c.moveTo(x(0, s), y(beat.time))
      c.lineTo(x(1, s), y(beat.time))
      c.stroke()
    }

    if (!flat) {
      const rail = fade(frame.combo >= 10 ? '#ffd24a' : '#c98a3a')
      for (const edge of [0, 1]) line(edge, rail, 4 + frame.energy * 4)
      frame.lanes.forEach(({ chord, left, width }, i) => {
        if (chord) i > 0 && line(left, 'rgba(255,241,220,.14)', 1)
        else line(left + width / 2, fade(frame.held.has(i) ? '#ffffff' : '#d9c7a4'), 5 - i * 0.7)
      })
      frame.lanes.forEach(({ pitch, left, width }, i) => {
        const color = colorOf(pitch)
        c.lineWidth = 3
        c.strokeStyle = color
        c.fillStyle = frame.held.has(i) ? `${color}cc` : '#1b100ccc'
        this.pill(c, x(left + width / 2, 1), hitY, width * road * 0.84, 30)
        c.fill()
        c.stroke()
      })
    }

    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const visible = frame.targets.filter((t) => t.time <= far && t.time + t.duration >= frame.time - 0.4).reverse()
    if (flat) for (const target of visible) this.bar(c, target, frame, x(frame.lanes[target.lane].left, 1), frame.lanes[target.lane].width * road, y, hitY)
    else {
      const fadeOf = (target: Target) => Math.min(1, (far - target.time) / (frame.approach * 0.22))
      // Tails before heads, so they do not cover the next note's name.
      for (const target of visible) {
        const { left, width } = frame.lanes[target.lane]
        const from = Math.max(target.time, frame.time)
        const to = Math.min(target.time + target.duration, far)
        if (target.duration <= 0.45 || target.state === 'missed' || to <= from) continue
        c.fillStyle = target.color
        c.globalAlpha = (target.state === 'hit' ? 0.75 : 0.4) * fadeOf(target)
        strip(left + width * 0.36, left + width * 0.64, to, from)
        c.fill()
      }
      for (const target of visible) {
        if (target.state === 'hit') continue
        const lane = frame.lanes[target.lane]
        const s = scale(target.time)
        const [atX, atY] = [x(lane.left + lane.width / 2, s), y(target.time)]
        const width = lane.width * road * 0.8 * s
        const height = Math.max(5, 34 * s)
        c.globalAlpha = target.state === 'missed' ? 0.3 : fadeOf(target)
        c.fillStyle = target.state === 'missed' ? '#8b7a70' : target.color
        this.pill(c, atX, atY, width, height)
        c.fill()
        c.fillStyle = 'rgba(255,255,255,.4)'
        this.pill(c, atX, atY - height * 0.3, width * 0.82, height * 0.13)
        c.fill()
        if (s > 0.36) this.label(c, target.label, atX, atY + 1, 21 * s, width)
      }
    }
    c.globalAlpha = 1

    this.rings = this.rings.filter((ring) => (ring.life -= elapsed * 3) > 0)
    for (const ring of this.rings) {
      const grow = 1 + (1 - ring.life) ** 0.5 * (ring.big ? 0.75 : 0.35)
      c.globalAlpha = ring.life
      c.strokeStyle = ring.color
      c.lineWidth = 4 * ring.life
      const { left, width } = frame.lanes[ring.lane]
      this.pill(c, x(left + width / 2, 1), hitY, width * road * 0.84 * grow, (flat ? 14 : 30) * grow * 1.3)
      c.stroke()
    }
    this.sparks = this.sparks.filter((spark) => (spark.life -= elapsed * 1.9) > 0)
    for (const spark of this.sparks) {
      spark.vy += 900 * elapsed
      spark.x += spark.vx * elapsed
      spark.y += spark.vy * elapsed
      c.globalAlpha = spark.life
      c.fillStyle = spark.color
      c.fillRect(spark.x - 2, spark.y - 2, 4 * spark.life + 1, 4 * spark.life + 1)
    }
    c.globalAlpha = 1
  }

  /** A note over the keyboard: as wide as its key and as tall as it is long. */
  private bar(c: CanvasRenderingContext2D, target: Target, { time }: Frame, left: number, width: number, y: (time: number) => number, hitY: number) {
    const playing = target.state === 'hit'
    const bottom = playing ? hitY : y(target.time)
    const top = Math.min(y(target.time + target.duration) + 4, playing ? hitY : bottom - 22)
    if (playing && time > target.time + target.duration) return
    c.globalAlpha = target.state === 'missed' ? 0.3 : 1
    c.fillStyle = target.state === 'missed' ? '#8b7a70' : target.color
    c.beginPath()
    c.roundRect(left + 2, top, width - 4, bottom - top, Math.min(8, width / 4))
    c.fill()
    if (playing) return
    this.label(c, target.label, left + width / 2, bottom - 13, 17, width)
    if (!target.finger) return
    const radius = Math.min(13, width * 0.34)
    c.fillStyle = '#1b100c'
    c.beginPath()
    c.arc(left + width / 2, bottom - 26 - radius, radius, 0, Math.PI * 2)
    c.fill()
    this.label(c, String(target.finger), left + width / 2, bottom - 25 - radius, 16, width, '#fff1dc')
  }

  private label(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, width: number, color = '#1b100c') {
    c.fillStyle = color
    c.font = `800 ${Math.min(size, (width * 1.7) / Math.max(3, text.length))}px "DM Sans Variable", sans-serif`
    c.fillText(text, x, y)
  }

  private pill(c: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
    c.beginPath()
    c.roundRect(x - width / 2, y - height / 2, width, height, height / 2)
  }
}
