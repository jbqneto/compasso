import { useState } from 'react'
import type { Song } from '../core/music'
import type { Result } from '../core/rhythmGame'
import { setState, useMessages, useStore } from '../core/store'
import { useKeys } from '../instruments/useKeys'
import { Icon } from '../ui/Icon'
import { KeyHint } from '../ui/KeyHint'
import { Strings } from '../ui/Strings'
import { switchTo } from '../ui/switchTo'
import { Highway } from './Highway'
import { LessonPlayer } from './LessonPlayer'
import { lessons, type Lesson } from './lessons'
import { levelIds, type LevelId } from './levels'
import { ResultPanel } from './ResultPanel'

/** On the piano path, the lessons that have a black key to their right. */
const SHARPS = [0, 1, 3, 4, 5, 7]
/** On the guitar path, the string each lesson sits on. */
const STRINGS = [4, 3, 1, 4, 2, 1, 3, 2, 0]

export function Learn() {
  const m = useMessages()
  const instrument = useStore((s) => s.instrument)
  const stars = useStore((s) => s.progress.stars)
  const songs = useStore((s) => s.songs)
  const [open, setOpen] = useState<Lesson | null>(null)
  const [practice, setPractice] = useState<Song | null>(null)

  if (open) return <LessonPlayer lesson={open} onClose={() => setOpen(null)} />
  if (practice) return <Practice song={practice} onClose={() => setPractice(null)} />

  const path = lessons.filter((l) => l.instrument === instrument)
  const mine = songs.filter((s) => s.notes.length)
  const isLocked = (lesson: Lesson) => {
    const before = path[path.indexOf(lesson) - 1]
    return before?.level === lesson.level && !stars[before.id]
  }
  const next = path.find((l) => !stars[l.id] && !isLocked(l)) ?? path[0]
  const other = instrument === 'piano' ? 'guitar' : 'piano'
  return (
    <div className="learn">
      <section className="hero">
        <h1>{m.instruments[instrument]}</h1>
        <img className="hero-art" src={`${import.meta.env.BASE_URL}art/${instrument}.webp`} alt="" />
        <div className="hero-text">
          <strong>{m.learn.title}</strong>
          <p>{m.learn.intro(instrument)}</p>
          <button className="primary" onClick={() => setOpen(next)}><Icon name="play" />{m.learn.begin(m.lessons[next.id].title)}</button>
          <p className="key-hint">{m.learn.keys}</p>
        </div>
        <button className="hero-other" onClick={() => switchTo(other)} aria-label={m.learn.other(m.instruments[other])}>
          <img src={`${import.meta.env.BASE_URL}art/${other}.webp`} alt="" />
          <span>{m.instruments[other]}</span>
        </button>
      </section>

      <section className="path" aria-label={m.learn.path}>
        {instrument === 'guitar' && <Strings />}
        {levelIds.map((level) => (
          <section className="stretch" key={level} aria-labelledby={`level-${level}`}>
            <h2 id={`level-${level}`}>{m.levels[level].name}</h2>
            <ol>
              {path.filter((l) => l.level === level).map((lesson) => {
                const index = path.indexOf(lesson)
                const locked = isLocked(lesson)
                const won = stars[lesson.id] ?? 0
                const { title, song } = m.lessons[lesson.id]
                return (
                  <li key={lesson.id} data-sharp={SHARPS.includes(index) || undefined} style={{ '--string': STRINGS[index] } as React.CSSProperties}>
                    <button className="step" disabled={locked} data-state={locked ? 'locked' : won ? 'done' : lesson === next ? 'next' : 'open'} onClick={() => setOpen(lesson)}
                      aria-label={`${title}${locked ? `, ${m.learn.locked}` : won ? `, ${m.learn.stars(won)}` : ''}`}>
                      <span className="step-mark"><Icon name={locked ? 'lock' : won ? 'star' : 'play'} />{won > 0 && <b>{won}</b>}</span>
                      <span className="step-text"><strong>{title}</strong><small>{song}</small></span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </section>

      <section className="library">
        <h2>{m.learn.yourSongs}</h2>
        {mine.length ? (
          <ul>
            {mine.map((song) => (
              <li key={song.id}><button onClick={() => setPractice(song)}><Icon name="play" /><strong>{song.title}</strong><span>{m.learn.songInfo(song.notes.length, song.bpm)}</span></button></li>
            ))}
          </ul>
        ) : (
          <p>{m.learn.empty} <button className="link" onClick={() => setState({ view: 'create' })}>{m.learn.createSong}</button></p>
        )}
      </section>
    </div>
  )
}

export function Practice({ song, onClose }: { song: Song; onClose: () => void }) {
  const m = useMessages()
  const instrument = useStore((s) => s.instrument)
  const [level, setLevel] = useState<LevelId | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  const choosing = !result && !level
  useKeys((code) => {
    if (!choosing) return false
    if (code === 'Escape') return onClose(), true
    const id = levelIds[Number(code.replace('Digit', '')) - 1]
    if (id) setLevel(id)
    return !!id
  }, () => {})

  if (result) return <ResultPanel title={song.title} result={result} onRetry={() => setResult(null)} onClose={onClose} />
  if (level) return <Highway song={song} instrument={instrument} level={level} onClose={() => setLevel(null)} onFinish={setResult} />
  return (
    <section className="choose">
      <h2>{m.learn.choose(song.title)}</h2>
      <div className="level-options">
        {levelIds.map((id, i) => (
          <button key={id} onClick={() => setLevel(id)}><strong>{m.levels[id].name}<KeyHint>{String(i + 1)}</KeyHint></strong><span>{m.levels[id].about}</span></button>
        ))}
      </div>
      <button className="secondary" onClick={onClose}>{m.learn.back}<KeyHint>Esc</KeyHint></button>
    </section>
  )
}
