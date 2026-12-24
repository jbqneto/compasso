import { useEffect, useRef } from 'react'

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('input:not([type=range]), select, textarea, [contenteditable]')

/** Teclas do computador pela posição física, para funcionar igual em ABNT2 e US. */
export function useKeys(onDown: (code: string) => boolean | void, onUp: (code: string) => void) {
  const handlers = useRef({ onDown, onUp })
  handlers.current = { onDown, onUp }
  useEffect(() => {
    const held = new Set<string>()
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || held.has(e.code)) return
      if (handlers.current.onDown(e.code)) {
        held.add(e.code)
        e.preventDefault()
      }
    }
    const up = (e: KeyboardEvent) => held.delete(e.code) && handlers.current.onUp(e.code)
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
