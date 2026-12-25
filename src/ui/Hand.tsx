export interface Tip { x: number; y: number; label: string; color?: string; lit?: boolean }
export type Tips = ReadonlyMap<number, Tip>

/** The picture is a right hand from above, never redrawn or bent: only placed, scaled as a whole, and mirrored for the left. */
const PICTURE = { width: 440, height: 522 }
/** With one key every 80 pixels, the fingertips of the picture are close to five keys in a row. */
const KEY = 80
const TOP = 27
/** From the thumb to the little finger: where the tip is, and the place for the number, just below the nail. */
const FINGERS = [
  { tip: 36, number: [57, 171] },
  { tip: 131, number: [139, 78] },
  { tip: 205, number: [220, 72] },
  { tip: 266, number: [274, 82] },
  { tip: 357, number: [342, 112] },
]

/**
 * A hand resting near the keys, with a number on each finger in use; the same number goes on the key, and that is what says exactly where.
 * `tips` are the places of the keys, `unit` is the distance between two of them and `top` is the height of the longest finger.
 */
export function Hand({ side, tips, unit, top }: { side: 'left' | 'right'; tips: Tips; unit: number; top: number }) {
  const scale = unit / KEY
  const across = side === 'right' ? scale : -scale
  const left = [...tips].reduce((sum, [finger, tip]) => sum + tip.x - FINGERS[finger - 1].tip * across, 0) / tips.size
  const up = top - TOP * scale
  return (
    <g aria-hidden="true">
      <image className="hand" href={`${import.meta.env.BASE_URL}art/hand.webp`} {...PICTURE} transform={`translate(${left} ${up}) scale(${across} ${scale})`} />
      {[...tips].map(([finger, tip]) => {
        const [x, y] = FINGERS[finger - 1].number
        return tip.label && <FingerLabel key={finger} tip={{ ...tip, x: left + x * across, y: up + y * scale }} size={unit * 0.23} />
      })}
    </g>
  )
}

export const FingerLabel = ({ tip, size }: { tip: Tip; size: number }) => (
  <g className="finger-label" aria-hidden="true" data-lit={tip.lit || undefined} style={{ '--note': tip.color } as React.CSSProperties}>
    <circle cx={tip.x} cy={tip.y} r={size} strokeWidth={size * 0.18} />
    <text x={tip.x} y={tip.y} fontSize={size * 1.36}>{tip.label}</text>
  </g>
)
