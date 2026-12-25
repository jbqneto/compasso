export interface Target {
  time: number
  duration: number
  lane: number
  label: string
  finger?: number
  color: string
  pitches: number[]
  state: 'pending' | 'hit' | 'missed'
}

export type Quality = 'perfect' | 'good'
export interface Result { score: number; accuracy: number; stars: number; bestCombo: number; hits: number; total: number; medianDelta: number }

/** Game rules, with no screen or sound. Times in seconds. */
export class RhythmGame {
  score = 0
  combo = 0
  bestCombo = 0
  energy = 0.5
  private deltas: number[] = []

  constructor(readonly targets: Target[], private readonly window: number) {}

  get multiplier() {
    return Math.min(4, 1 + Math.floor(this.combo / 10))
  }

  press(lane: number, time: number): { target: Target; quality: Quality } | null {
    let best: Target | undefined
    for (const target of this.targets) {
      if (target.lane !== lane || target.state !== 'pending') continue
      const distance = Math.abs(target.time - time)
      if (distance <= this.window && (!best || distance < Math.abs(best.time - time))) best = target
    }
    if (!best) {
      this.breakCombo()
      return null
    }
    const delta = time - best.time
    const quality: Quality = Math.abs(delta) <= this.window * 0.45 ? 'perfect' : 'good'
    best.state = 'hit'
    this.deltas.push(delta)
    this.combo++
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    this.score += (quality === 'perfect' ? 100 : 60) * this.multiplier
    this.energy = Math.min(1, this.energy + 0.04)
    return { target: best, quality }
  }

  /** Marks as missed the notes whose window has passed. */
  update(time: number) {
    for (const target of this.targets) {
      if (target.state !== 'pending' || time - target.time <= this.window) continue
      target.state = 'missed'
      this.breakCombo()
    }
  }

  private breakCombo() {
    this.combo = 0
    this.energy = Math.max(0, this.energy - 0.06)
  }

  result(): Result {
    const hits = this.deltas.length
    const total = this.targets.length
    const accuracy = total ? hits / total : 0
    const sorted = this.deltas.toSorted((a, b) => a - b)
    const stars = accuracy >= 0.9 ? 3 : accuracy >= 0.75 ? 2 : accuracy >= 0.5 ? 1 : 0
    return { score: this.score, accuracy, stars, bestCombo: this.bestCombo, hits, total, medianDelta: sorted[hits >> 1] ?? 0 }
  }
}
