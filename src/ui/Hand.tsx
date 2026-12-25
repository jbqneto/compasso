import { useId } from 'react'

export interface Tip { x: number; y: number; label?: string; color?: string; lit?: boolean }
type Point = readonly [x: number, y: number]
interface Finger {
  tip: Point
  /** Where the finger joins the hand: bending it leaves this line in place, so no seam shows. */
  base: readonly [Point, Point]
  /** The part of the picture that belongs to the finger. */
  shape: string
}

/** The picture is a right hand from above; everything here is in its pixels, from the thumb to the little finger. */
const PICTURE = { width: 440, height: 522, key: 80 }
const FINGERS: Finger[] = [
  { tip: [36, 137], base: [[76, 256], [116, 210]], shape: '118,213 78,259 20,262 -20,250 -20,90 100,100 118,190' },
  { tip: [131, 36], base: [[128, 158], [184, 142]], shape: '122,163 184,145 184,134 182,100 170,-20 90,-20 112,100' },
  { tip: [205, 27], base: [[184, 142], [246, 145]], shape: '184,145 246,148 247,138 250,80 241,-20 170,-20 182,100 184,134' },
  { tip: [266, 38], base: [[246, 145], [294, 160]], shape: '246,148 294,163 294,155 302,130 312,95 312,-20 241,-20 250,80 247,138' },
  { tip: [357, 74], base: [[294, 160], [322, 192]], shape: '294,163 322,195 340,200 400,120 400,-20 312,-20 312,95 302,130 294,155' },
]
const PALM = '-20,540 -20,300 70,263 116,210 128,158 184,142 246,145 294,160 324,194 460,200 460,540'

/** Where the fingertips are in the picture as it was drawn. */
export const restingTips = (unit: number) => FINGERS.map(({ tip: [x, y] }) => ({ x: (x * unit) / PICTURE.key, y: (y * unit) / PICTURE.key }))

/** Moves the tip by (dx, dy) and each point of the finger in proportion to its distance from the base. */
function bend({ tip, base: [a, b] }: Finger, dx: number, dy: number) {
  const n = [b[1] - a[1], a[0] - b[0]]
  const reach = (tip[0] - a[0]) * n[0] + (tip[1] - a[1]) * n[1]
  const [nx, ny] = [n[0] / reach, n[1] / reach]
  const away = -(a[0] * nx + a[1] * ny)
  return `matrix(${1 + dx * nx} ${dy * nx} ${dx * ny} ${1 + dy * ny} ${dx * away} ${dy * away})`
}

/**
 * A hand seen from above, with each fingertip where `tips` says, so it fits any position.
 * `tips` goes from the thumb (1) to the little finger (5); the missing ones follow their neighbors. `unit` is the distance between two fingertips at rest.
 */
export function Hand({ side, tips, unit, name }: { side: 'left' | 'right'; tips: ReadonlyMap<number, Tip>; unit: number; name?: string }) {
  const id = useId()
  const scale = unit / PICTURE.key
  // The left hand is the picture in a mirror.
  const mirror = side === 'right' ? 1 : -1
  const known = [...tips].sort((a, b) => a[0] - b[0])
  const wanted = known.map(([finger, tip]) => ({ finger, x: (mirror * tip.x) / scale - FINGERS[finger - 1].tip[0], y: tip.y / scale - FINGERS[finger - 1].tip[1] }))
  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length
  // The thumb reaches up from the side, so the other fingers decide how high the hand is.
  const long = wanted.filter((w) => w.finger > 1)
  const hand = { x: mean(wanted.map((w) => w.x)), y: mean((long.length ? long : wanted).map((w) => w.y)) + 8 }
  const moves = FINGERS.map((_, i) => {
    const below = wanted.findLast((w) => w.finger <= i + 1)
    const above = wanted.find((w) => w.finger >= i + 1)
    const [a, b] = [below ?? above!, above ?? below!]
    const t = a === b ? 0 : (i + 1 - a.finger) / (b.finger - a.finger)
    // A free finger at the end of the hand follows to the side, but stays at rest.
    return { x: a.x + (b.x - a.x) * t - hand.x, y: a === b && a.finger !== i + 1 ? 0 : a.y + (b.y - a.y) * t - hand.y }
  })
  const place = ([x, y]: Point): Point => [mirror * (x + hand.x) * scale, (y + hand.y) * scale]
  const picture = <image href={`${import.meta.env.BASE_URL}art/hand.webp`} width={PICTURE.width} height={PICTURE.height} />
  return (
    <g className="hand" aria-hidden="true">
      <g className="skin" transform={`scale(${mirror * scale} ${scale}) translate(${hand.x} ${hand.y})`}>
        <clipPath id={`${id}palm`}><polygon points={PALM} /></clipPath>
        <g clipPath={`url(#${id}palm)`}>{picture}</g>
        {FINGERS.map((finger, i) => (
          <g key={i} transform={bend(finger, moves[i].x, moves[i].y)}>
            <clipPath id={`${id}${i}`}><polygon points={finger.shape} /></clipPath>
            <g clipPath={`url(#${id}${i})`}>{picture}</g>
          </g>
        ))}
      </g>
      {known.map(([finger, tip]) => {
        const [a, b] = FINGERS[finger - 1].base
        const [x, y] = place([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
        const t = Math.min(0.6, (unit * 0.58) / Math.hypot(x - tip.x, y - tip.y))
        const [cx, cy] = [tip.x + (x - tip.x) * t, tip.y + (y - tip.y) * t]
        return tip.label && (
          <g key={finger} className="finger-label" data-lit={tip.lit || undefined} style={{ '--note': tip.color } as React.CSSProperties}>
            <circle cx={cx} cy={cy} r={unit * 0.25} strokeWidth={unit * 0.045} />
            <text x={cx} y={cy} fontSize={unit * 0.34}>{tip.label}</text>
          </g>
        )
      })}
      {name && <text className="hand-name" x={place([194, 262])[0]} y={place([194, 262])[1]} fontSize={unit * 0.28}>{name}</text>}
    </g>
  )
}
