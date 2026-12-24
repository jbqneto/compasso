import { colorOf } from '../core/music'
import type { Target } from '../core/rhythmGame'

interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Ring { lane: number; life: number; color: string; big: boolean }

export interface Frame {
  time: number
  approach: number
  lanes: { pitch: number }[]
  held: ReadonlySet<number>
  targets: Target[]
  beats: { time: number; strong: boolean }[]
  energy: number
  combo: number
}

const DEPTH = 3.4

export const roadWidth = (width: number, lanes: number) => Math.min(width - 24, Math.max(320, lanes * 112))

/** Draws the highway in perspective. Knows nothing about rules or sound. */
export class Stage {
  private sparks: Spark[] = []
  private rings: Ring[] = []
  private last = performance.now()
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private readonly canvas: HTMLCanvasElement) {}

  hit(lane: number, lanes: number, color: string, perfect: boolean) {
    this.rings.push({ lane, life: 1, color, big: perfect })
    if (this.calm) return
    const { clientWidth: w, clientHeight: h } = this.canvas
    const road = roadWidth(w, lanes)
    const x = w / 2 - road / 2 + ((lane + 0.5) * road) / lanes
    for (let i = 0; i < (perfect ? 18 : 9); i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9
      const speed = 160 + Math.random() * 380
      this.sparks.push({ x, y: h - 26, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color })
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

    const count = frame.lanes.length
    const road = roadWidth(w, count)
    const laneWidth = road / count
    const hitY = h - 26
    const near = 1 / (1 + DEPTH)
    const horizon = (h * 0.06 - hitY * near) / (1 - near)
    const scale = (time: number) => 1 / Math.max(0.6, 1 + ((time - frame.time) / frame.approach) * DEPTH)
    const y = (s: number) => horizon + (hitY - horizon) * s
    const x = (edge: number, s: number) => w / 2 + (edge * laneWidth - road / 2) * s
    const strip = (from: number, to: number, s0: number, s1: number) => {
      c.beginPath()
      c.moveTo(x(from, s0), y(s0))
      c.lineTo(x(to, s0), y(s0))
      c.lineTo(x(to, s1), y(s1))
      c.lineTo(x(from, s1), y(s1))
      c.closePath()
    }

    const fog = c.createLinearGradient(0, y(near), 0, h)
    fog.addColorStop(0, 'rgba(24,28,46,0)')
    fog.addColorStop(0.35, 'rgba(24,28,46,.85)')
    fog.addColorStop(1, 'rgba(34,39,64,.95)')
    c.fillStyle = fog
    strip(0, count, near, 1.12)
    c.fill()

    frame.lanes.forEach((lane, i) => {
      if (!frame.held.has(i)) return
      const beam = c.createLinearGradient(0, hitY, 0, y(near * 1.6))
      beam.addColorStop(0, `${colorOf(lane.pitch)}66`)
      beam.addColorStop(1, `${colorOf(lane.pitch)}00`)
      c.fillStyle = beam
      strip(i, i + 1, near * 1.6, 1.12)
      c.fill()
    })

    for (const beat of frame.beats) {
      if (beat.time < frame.time - 0.1 || beat.time > frame.time + frame.approach) continue
      const s = scale(beat.time)
      c.strokeStyle = `rgba(214,220,255,${(beat.strong ? 0.42 : 0.13) * s})`
      c.lineWidth = beat.strong ? 2 : 1
      c.beginPath()
      c.moveTo(x(0, s), y(s))
      c.lineTo(x(count, s), y(s))
      c.stroke()
    }

    const rail = c.createLinearGradient(0, y(near), 0, hitY)
    rail.addColorStop(0, 'rgba(154,147,255,0)')
    rail.addColorStop(1, `rgba(${frame.combo >= 10 ? '104,220,199' : '154,147,255'},${0.35 + frame.energy * 0.6})`)
    for (let i = 0; i <= count; i++) {
      const edge = i === 0 || i === count
      c.strokeStyle = edge ? rail : 'rgba(214,220,255,.09)'
      c.lineWidth = edge ? 3 : 1
      c.beginPath()
      c.moveTo(x(i, near), y(near))
      c.lineTo(x(i, 1.12), y(1.12))
      c.stroke()
    }

    frame.lanes.forEach((lane, i) => {
      const color = colorOf(lane.pitch)
      c.lineWidth = 3
      c.strokeStyle = color
      c.fillStyle = frame.held.has(i) ? `${color}aa` : `${color}1f`
      this.pill(c, x(i + 0.5, 1), hitY, laneWidth * 0.84, 30)
      c.fill()
      c.stroke()
    })

    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const visible = frame.targets
      .filter((t) => t.time <= frame.time + frame.approach && t.time + t.duration >= frame.time - 0.4)
      .reverse()
    const fadeOf = (target: Target) => Math.min(1, (frame.time + frame.approach - target.time) / (frame.approach * 0.22))
    // Tails before heads, so they do not cover the next note's name.
    for (const target of visible) {
      const { lane } = target
      const end = target.time + target.duration
      if (target.duration > 0.45 && target.state !== 'missed') {
        const from = scale(Math.max(target.time, frame.time))
        const to = scale(Math.min(end, frame.time + frame.approach))
        if (to < from) {
          c.fillStyle = target.color
          c.globalAlpha = (target.state === 'hit' ? 0.6 : 0.3) * fadeOf(target)
          strip(lane + 0.36, lane + 0.64, to, from)
          c.fill()
        }
      }
    }
    for (const target of visible) {
      if (target.state === 'hit') continue
      const { lane } = target
      const s = scale(target.time)
      const width = laneWidth * 0.8 * s
      const height = Math.max(5, 34 * s)
      c.globalAlpha = target.state === 'missed' ? 0.22 : fadeOf(target)
      c.fillStyle = target.state === 'missed' ? '#6b7390' : target.color
      this.pill(c, x(lane + 0.5, s), y(s), width, height)
      c.fill()
      c.fillStyle = 'rgba(255,255,255,.4)'
      this.pill(c, x(lane + 0.5, s), y(s) - height * 0.3, width * 0.82, height * 0.13)
      c.fill()
      if (s > 0.36) {
        c.fillStyle = '#10131f'
        c.font = `700 ${Math.min(21 * s, (width * 1.7) / Math.max(3, target.label.length))}px "DM Sans Variable", sans-serif`
        c.fillText(target.label, x(lane + 0.5, s), y(s) + 1)
      }
    }
    c.globalAlpha = 1

    this.rings = this.rings.filter((ring) => (ring.life -= elapsed * 3) > 0)
    for (const ring of this.rings) {
      const grow = 1 + (1 - ring.life) ** 0.5 * (ring.big ? 0.75 : 0.35)
      c.globalAlpha = ring.life
      c.strokeStyle = ring.color
      c.lineWidth = 4 * ring.life
      this.pill(c, x(ring.lane + 0.5, 1), hitY, laneWidth * 0.84 * grow, 30 * grow * 1.3)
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

  private pill(c: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
    c.beginPath()
    c.roundRect(x - width / 2, y - height / 2, width, height, height / 2)
  }
}
