export interface Tip { x: number; y: number; label?: string }

/**
 * A hand seen from above, drawn from where each fingertip is, so it fits any position.
 * `tips` goes from the thumb (1) to the little finger (5); the missing ones rest beside their neighbors. `unit` is the width of a key.
 */
export function Hand({ side, tips, unit }: { side: 'left' | 'right'; tips: ReadonlyMap<number, Tip>; unit: number }) {
  const direction = side === 'right' ? 1 : -1
  const known = [...tips.keys()]
  const at = (finger: number): Tip => {
    const tip = tips.get(finger)
    if (tip) return tip
    const below = known.filter((f) => f < finger).sort((a, b) => b - a)[0]
    const above = known.filter((f) => f > finger).sort((a, b) => a - b)[0]
    const from = tips.get(below ?? above)!
    const y = Math.max(...known.map((f) => tips.get(f)!.y)) + (finger === 1 ? unit * 0.7 : unit * 0.15)
    if (below && above) return { x: from.x + ((tips.get(above)!.x - from.x) * (finger - below)) / (above - below), y }
    return { x: from.x + direction * (finger - (below ?? above)) * unit * 0.9, y }
  }
  const [thumb, ...fingers] = [1, 2, 3, 4, 5].map(at)
  const middle = fingers.reduce((sum, tip) => sum + tip.x, 0) / 4
  const knuckles = Math.max(...fingers.map((tip) => tip.y)) + unit * 1.5
  const palm = { left: middle - unit * 1.45, top: knuckles - unit * 0.25, width: unit * 2.9, height: unit * 2.5 }
  const paths = [
    ...fingers.map((tip, i) => ({ d: `M${middle + direction * (i - 1.5) * unit * 0.74} ${knuckles + unit * 0.3}L${tip.x} ${tip.y}`, width: unit * (i === 3 ? 0.54 : 0.64) })),
    { d: `M${middle - direction * unit * 0.8} ${knuckles + unit * 1.7}Q${thumb.x + direction * unit * 0.1} ${knuckles + unit * 0.9} ${thumb.x} ${thumb.y}`, width: unit * 0.72 },
  ]
  return (
    <g className="hand" aria-hidden="true">
      {paths.map((p) => <path key={p.d} d={p.d} strokeWidth={p.width + 6} className="hand-edge" />)}
      <rect x={palm.left - 3} y={palm.top - 3} width={palm.width + 6} height={palm.height + 6} rx={unit * 0.8} className="hand-edge" />
      {paths.map((p) => (
        <g key={p.d}>
          <path d={p.d} strokeWidth={p.width + 6} className="hand-edge" />
          <path d={p.d} strokeWidth={p.width} />
        </g>
      ))}
      <rect {...{ x: palm.left, y: palm.top, width: palm.width, height: palm.height }} rx={unit * 0.75} />
      {[thumb, ...fingers].map((tip, i) => tip.label && (
        <g key={i} className="finger-label">
          <circle cx={tip.x} cy={tip.y} r={unit * 0.27} />
          <text x={tip.x} y={tip.y} fontSize={unit * 0.36}>{tip.label}</text>
        </g>
      ))}
    </g>
  )
}
