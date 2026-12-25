import { flushSync } from 'react-dom'
import type { InstrumentId } from '../core/music'
import { setState } from '../core/store'

/** Changes the instrument, sliding its color over the page where the browser can. */
export function switchTo(instrument: InstrumentId) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return setState({ instrument })
  document.startViewTransition(() => flushSync(() => setState({ instrument })))
}
