import { useEffect, useRef } from 'react'

/** The six guitar strings over the lesson path. They vibrate when the pointer crosses them. */
export function Strings() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const host = canvas.parentElement!
    const strings = Array.from({ length: 6 }, () => ({ amplitude: 0, at: 0.5, phase: 0 }))
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let lastY = 0
    const lineY = (i: number, h: number) => h * (0.1 + i * 0.16)

    const draw = () => {
      const ratio = Math.min(2, devicePixelRatio)
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      canvas.width = w * ratio
      canvas.height = h * ratio
      const c = canvas.getContext('2d')!
      c.scale(ratio, ratio)
      strings.forEach((string, i) => {
        string.phase += 0.55 + i * 0.06
        string.amplitude *= 0.965
        const swing = Math.sin(string.phase) * string.amplitude
        const base = lineY(i, h)
        const glow = Math.min(1, string.amplitude / 9)
        c.strokeStyle = `rgba(${232 + glow * 23},${214 + glow * 30},${176 + glow * 50},${0.72 + glow * 0.28})`
        c.lineWidth = 1.2 + i * 0.6
        c.beginPath()
        c.moveTo(0, base)
        c.quadraticCurveTo(string.at * w, base + swing * 2, w, base)
        c.stroke()
      })
      frame = strings.some((s) => s.amplitude > 0.08) ? requestAnimationFrame(draw) : 0
    }
    const pluck = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      const y = e.clientY - box.top
      strings.forEach((string, i) => {
        const line = lineY(i, box.height)
        if ((lastY - line) * (y - line) < 0) {
          string.amplitude = Math.min(11, 4 + Math.abs(y - lastY) * 0.5)
          string.at = Math.min(0.92, Math.max(0.08, (e.clientX - box.left) / box.width))
          string.phase = Math.PI / 2
        }
      })
      lastY = y
      if (!frame) draw()
    }
    draw()
    const observer = new ResizeObserver(() => frame || draw())
    observer.observe(canvas)
    if (!still) host.addEventListener('pointermove', pluck)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      host.removeEventListener('pointermove', pluck)
    }
  }, [])
  return <canvas ref={ref} className="strings" aria-hidden="true" />
}
