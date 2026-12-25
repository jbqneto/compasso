import { useSyncExternalStore } from 'react'
import { browserLocale, messages, type Locale } from '../i18n/messages'
import { createSong, LETTER_NAMES, type InstrumentId, type Notation, type Song } from './music'

interface Progress { xp: number; streak: number; lastDay: string; stars: Record<string, number> }

interface Saved {
  songs: Song[]
  currentId: string
  progress: Progress
  notation: Notation
  instrument: InstrumentId
  locale: Locale
  /** What the person plays on, which changes where the fingers go. */
  hands: 'computer' | 'touch' | 'real'
  /** Manual sound delay adjustment, in seconds. */
  offset: number
}

interface State extends Saved { view: 'learn' | 'create' }

const KEY = 'compasso:v2'

/** v1 stored Portuguese ids. */
export const fromV1 = (saved: string) => saved
  .replaceAll('"violao"', '"guitar"')
  .replace('"notation":"do"', '"notation":"solfege"')
  .replace('"notation":"c"', '"notation":"letters"')
  .replace(/"v(\d)":/g, '"g$1":')

function load(): State {
  const locale = browserLocale()
  const first = createSong(messages[locale].firstSong)
  const initial: State = {
    songs: [first], currentId: first.id, notation: locale === 'en' ? 'letters' : 'solfege', instrument: 'piano', locale, offset: 0, hands: globalThis.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'computer', view: 'learn',
    progress: { xp: 0, streak: 0, lastDay: '', stars: {} },
  }
  try {
    return { ...initial, ...(JSON.parse(localStorage.getItem(KEY) ?? fromV1(localStorage.getItem('compasso:v1') ?? '{}')) as Partial<Saved>) }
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
    console.error('Could not save in the browser:', error)
  }
  listeners.forEach((notify) => notify())
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore((notify) => {
    listeners.add(notify)
    return () => listeners.delete(notify)
  }, () => select(state))
}

export const getMessages = () => messages[state.locale]
export const useMessages = () => messages[useStore((s) => s.locale)]

export function useNoteNames() {
  const { solfege } = useMessages()
  return useStore((s) => s.notation) === 'solfege' ? solfege : LETTER_NAMES
}

export const currentSong = (s: State = state) => s.songs.find((song) => song.id === s.currentId) ?? s.songs[0]

/** Only the commands (commands.ts) call this: it is the single place where songs change. */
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
