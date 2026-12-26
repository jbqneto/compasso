import { useEffect } from 'react'

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>
const ARROWS: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Index of the box an arrow key leads to: the closest one on that side, preferring the ones in line. */
export function nearestBox(from: Box, boxes: Box[], [x, y]: [number, number]): number {
  const middle = (b: Box) => [(b.left + b.right) / 2, (b.top + b.bottom) / 2]
  const [fx, fy] = middle(from)
  let best = -1
  let least = Infinity
  boxes.forEach((box, i) => {
    const [bx, by] = middle(box)
    const ahead = (bx - fx) * x + (by - fy) * y
    if (ahead < 2) return
    const gap = x ? Math.max(0, box.top - from.bottom, from.top - box.bottom) : Math.max(0, box.left - from.right, from.left - box.right)
    // Left and right stay on the row while it lasts.
    const score = ahead + gap * (x ? 100 : 3) + Math.abs(x ? by - fy : bx - fx) * 0.2
    if (score < least) [best, least] = [i, score]
  })
  return best
}

/** The whole site without a mouse: arrows walk between the controls, and Enter presses the main button when nothing has the focus. */
export function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      const dialog = document.querySelector<HTMLElement>('dialog[open], :popover-open')
      const root = dialog ?? document
      const focused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
      const main = () => root.querySelector<HTMLElement>(dialog ? 'button' : 'main .primary:enabled')
      if (e.key === 'Enter' && !focused && !dialog && !e.repeat) {
        const button = main()
        if (button) e.preventDefault()
        return button?.click()
      }
      const direction = ARROWS[e.key]
      if (!direction) return
      // Lists and numbers change with up and down, and text and sliders with left and right: the other two arrows leave them.
      if (focused?.matches(direction[1] ? 'select, input[type=number]' : 'input:not([type=file], [type=number])')) return
      const next = focused ? step(root, focused, direction) : root.querySelector<HTMLElement>('main [data-mark=target]') ?? main() ?? root.querySelector<HTMLElement>('main .listen, main [tabindex="0"], main button:enabled')
      if (!next) return
      e.preventDefault()
      next.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

function step(root: ParentNode, focused: HTMLElement, direction: [number, number]) {
  const controls = [...root.querySelectorAll<HTMLElement>('button:enabled, a[href], input:enabled, select:enabled, summary, [tabindex="0"]')]
    .filter((el) => el !== focused && !el.closest('.pads, dialog:not([open])') && el.checkVisibility())
  return controls[nearestBox(visibleBox(focused), controls.map(visibleBox), direction)]
}

/** The note editor is taller than the window it scrolls in: only the part that shows counts. */
function visibleBox(el: HTMLElement): Box {
  const { left, right, top, bottom } = el.getBoundingClientRect()
  const area = el.closest('.roll-scroll')?.getBoundingClientRect()
  if (!area) return { left, right, top, bottom }
  const x = (value: number) => Math.min(area.right, Math.max(area.left, value))
  const y = (value: number) => Math.min(area.bottom, Math.max(area.top, value))
  return { left: x(left), right: x(right), top: y(top), bottom: y(bottom) }
}
