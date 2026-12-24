import type { Result } from '../core/rhythmGame'
import { setState, useStore } from '../core/store'
import { Icon } from '../ui/Icon'

interface Props { title: string; result: Result; onRetry: () => void; onClose: () => void }

export function ResultPanel({ title, result, onRetry, onClose }: Props) {
  const offset = useStore((s) => s.offset)
  const late = Math.round(result.medianDelta * 1000)
  return (
    <section className="result">
      <div className="stars" aria-label={`${result.stars} de 3 estrelas`}>
        {[1, 2, 3].map((n) => <span key={n} data-on={n <= result.stars || undefined} style={{ '--i': n } as React.CSSProperties}><Icon name="star" /></span>)}
      </div>
      <h2>{title}</h2>
      <p>Você acertou {result.hits} de {result.total} notas ({Math.round(result.accuracy * 100)}%), com {result.bestCombo} seguidas na melhor sequência e {result.score.toLocaleString('pt-BR')} pontos.</p>
      {result.hits >= 8 && Math.abs(late) > 25 && (
        <p className="calibrate">
          Você tocou em média {Math.abs(late)} ms {late > 0 ? 'depois' : 'antes'} do tempo. Se parecia certo no ouvido, pode ser atraso do som.
          <button className="link" onClick={() => { setState({ offset: Math.max(-0.2, Math.min(0.3, offset + result.medianDelta)) }); onRetry() }}>Compensar e tocar de novo</button>
        </p>
      )}
      <div className="row">
        <button className="primary" autoFocus onClick={result.stars ? onClose : onRetry}>{result.stars ? 'Continuar' : 'Tentar de novo'}</button>
        <button className="secondary" onClick={result.stars ? onRetry : onClose}>{result.stars ? 'Tocar de novo' : 'Voltar à trilha'}</button>
      </div>
    </section>
  )
}
