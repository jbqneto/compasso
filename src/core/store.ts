import { useSyncExternalStore } from 'react'
import { createSong, type InstrumentId, type Notation, type Song } from './music'

interface Progress { xp: number; streak: number; lastDay: string; stars: Record<string, number> }

interface Saved {
  songs: Song[]
  currentId: string
  progress: Progress
  notation: Notation
  instrument: InstrumentId
  /** Ajuste manual de atraso do som, em segundos. */
  offset: number
}

interface State extends Saved { view: 'aprender' | 'criar' }

const KEY = 'compasso:v1'

function load(): State {
  const first = createSong('Minha primeira música')
  const initial: State = {
    songs: [first], currentId: first.id, notation: 'do', instrument: 'piano', offset: 0, view: 'aprender',
    progress: { xp: 0, streak: 0, lastDay: '', stars: {} },
  }
  try {
    return { ...initial, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>) }
  } catch {
    return initial
  }
}

let state = load()
const listeners = new Set<() => void>()
const history: { songs: Song[]; currentId: string }[] = []

export const getState = () => state

export function setState(patch: Partial<State>) {
  state = { ...state, ...patch }
  const { view: _view, ...saved } = state
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch (error) {
    console.error('Não foi possível salvar no navegador:', error)
  }
  listeners.forEach((notify) => notify())
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore((notify) => {
    listeners.add(notify)
    return () => listeners.delete(notify)
  }, () => select(state))
}

export const currentSong = (s: State = state) => s.songs.find((song) => song.id === s.currentId) ?? s.songs[0]

/** Só os comandos (commands.ts) chamam isto: é o ponto único de mudança das músicas. */
export function setSongs(songs: Song[], currentId = state.currentId) {
  history.push({ songs: state.songs, currentId: state.currentId })
  if (history.length > 50) history.shift()
  setState({ songs, currentId })
}

export function undo() {
  const last = history.pop()
  if (last) setState(last)
}

export function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

export function finishLesson(id: string, stars: number) {
  const { progress } = state
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  const streak = progress.lastDay === dayKey(today) ? progress.streak : progress.lastDay === dayKey(yesterday) ? progress.streak + 1 : 1
  setState({
    progress: {
      xp: progress.xp + 10 + stars * 5,
      streak,
      lastDay: dayKey(today),
      stars: { ...progress.stars, [id]: Math.max(stars, progress.stars[id] ?? 0) },
    },
  })
}
