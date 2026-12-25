import type { Result } from '../core/rhythmGame'
import { useKeys } from '../instruments/useKeys'
import { setState, useMessages, useStore } from '../core/store'
import { Icon } from '../ui/Icon'
import { KeyHint } from '../ui/KeyHint'

interface Props { title: string; result: Result; onRetry: () => void; onClose: () => void }

export function ResultPanel({ title, result, onRetry, onClose }: Props) {
  const m = useMessages()
  const offset = useStore((s) => s.offset)
  useKeys((code) => code === 'Escape' && (onClose(), true), () => {})
  const late = Math.round(result.medianDelta * 1000)
  return (
    <section className="result">
      <div className="stars" aria-label={m.learn.stars(result.stars)}>
        {[1, 2, 3].map((n) => <span key={n} data-on={n <= result.stars || undefined} style={{ '--i': n } as React.CSSProperties}><Icon name="star" /></span>)}
      </div>
      <h2>{title}</h2>
      <p>{m.result.summary(result.hits, result.total, Math.round(result.accuracy * 100), result.bestCombo, result.score.toLocaleString(m.number))}</p>
      {result.hits >= 8 && Math.abs(late) > 25 && (
        <p className="calibrate">
          {m.result.timing(Math.abs(late), late > 0)}{' '}
          <button className="link" onClick={() => { setState({ offset: Math.max(-0.2, Math.min(0.3, offset + result.medianDelta)) }); onRetry() }}>{m.result.compensate}</button>
        </p>
      )}
      <div className="row">
        <button className="primary" autoFocus onClick={result.stars ? onClose : onRetry}>{result.stars ? m.result.next : m.result.retry}<KeyHint>Enter</KeyHint></button>
        <button className="secondary" onClick={result.stars ? onRetry : onClose}>{result.stars ? m.result.again : m.result.back}</button>
      </div>
    </section>
  )
}
