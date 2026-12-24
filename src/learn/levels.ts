export type LevelId = 'beginner' | 'intermediate' | 'advanced'

export interface Level {
  /** Speed relative to the song's tempo. */
  speed: number
  /** Hit tolerance and how early the note appears, in seconds. */
  window: number
  approach: number
}

export const levels: Record<LevelId, Level> = {
  beginner: { speed: 0.7, window: 0.17, approach: 3.4 },
  intermediate: { speed: 0.9, window: 0.13, approach: 2.5 },
  advanced: { speed: 1, window: 0.09, approach: 1.8 },
}

export const levelIds = Object.keys(levels) as LevelId[]
