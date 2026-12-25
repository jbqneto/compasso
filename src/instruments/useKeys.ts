import { useEffect, useRef } from 'react'

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('input:not([type=range]), select, textarea, [contenteditable]')

/** Computer keys by physical position, so ABNT2 and US layouts work the same. */
export function useKeys(onDown: (code: string) => boolean | void, onUp: (code: string) => void) {
  const handlers = useRef({ onDown, onUp })
  handlers.current = { onDown, onUp }
  useEffect(() => {
    const held = new Set<string>()
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || document.querySelector('dialog[open]')) return
      // Repeats of a held key must not reach the button that has just received the focus.
      if (held.has(e.code)) return e.preventDefault()
      if (handlers.current.onDown(e.code)) {
        held.add(e.code)
        e.preventDefault()
      }
    }
    const up = (e: KeyboardEvent) => {
      if (!held.delete(e.code)) return
      e.preventDefault()
      handlers.current.onUp(e.code)
    }
    const releaseAll = () => {
      held.forEach((code) => handlers.current.onUp(code))
      held.clear()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', releaseAll)
      releaseAll()
    }
  }, [])
}
