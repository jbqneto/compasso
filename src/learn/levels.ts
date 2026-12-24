export type LevelId = 'iniciante' | 'intermediario' | 'avancado'

export interface Level {
  name: string
  about: string
  /** Velocidade em relação ao andamento da música. */
  speed: number
  /** Tolerância do acerto e antecedência com que a nota aparece, em segundos. */
  window: number
  approach: number
}

export const levels: Record<LevelId, Level> = {
  iniciante: { name: 'Iniciante', about: 'Mais devagar, com folga para acertar.', speed: 0.7, window: 0.17, approach: 3.4 },
  intermediario: { name: 'Intermediário', about: 'Quase no andamento original.', speed: 0.9, window: 0.13, approach: 2.5 },
  avancado: { name: 'Avançado', about: 'Andamento original e tolerância curta.', speed: 1, window: 0.09, approach: 1.8 },
}

export const levelIds = Object.keys(levels) as LevelId[]
