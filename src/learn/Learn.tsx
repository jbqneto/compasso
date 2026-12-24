import { useState } from 'react'
import type { Song } from '../core/music'
import type { Result } from '../core/rhythmGame'
import { setState, useStore } from '../core/store'
import { Icon } from '../ui/Icon'
import { Strings } from '../ui/Strings'
import { Highway } from './Highway'
import { LessonPlayer } from './LessonPlayer'
import { lessons, type Lesson } from './lessons'
import { levelIds, levels, type LevelId } from './levels'
import { ResultPanel } from './ResultPanel'

/** Altura de cada lição na pauta, como notas de uma melodia. */
const HEIGHTS = [66, 50, 34, 58, 42, 26, 50, 34, 18]

export function Learn() {
  const instrument = useStore((s) => s.instrument)
  const stars = useStore((s) => s.progress.stars)
  const songs = useStore((s) => s.songs)
  const [open, setOpen] = useState<Lesson | null>(null)
  const [practice, setPractice] = useState<Song | null>(null)

  if (open) return <LessonPlayer lesson={open} onClose={() => setOpen(null)} />
  if (practice) return <Practice song={practice} onClose={() => setPractice(null)} />

  const path = lessons.filter((l) => l.instrument === instrument)
  const mine = songs.filter((s) => s.notes.length)
  return (
    <div className="learn">
      <div className="intro">
        <h1>Aprenda tocando</h1>
        <p>Cada nota da pauta é uma lição: você conhece o som, encontra no {instrument === 'piano' ? 'teclado' : 'braço'} e toca uma música na pista. Comece pelo nível que combina com você.</p>
      </div>

      <div className="staff" key={instrument}>
        <Strings />
        {levelIds.map((level, bar) => (
          <section className="measure" key={level} aria-labelledby={`nivel-${level}`}>
            <h2 id={`nivel-${level}`}>{levels[level].name}</h2>
            <ol>
              {path.filter((l) => l.level === level).map((lesson, i, all) => {
                const locked = i > 0 && !stars[all[i - 1].id]
                const won = stars[lesson.id] ?? 0
                const index = bar * 3 + i
                return (
                  <li key={lesson.id} style={{ '--y': HEIGHTS[index], '--i': index } as React.CSSProperties}>
                    <button className="note" disabled={locked} data-state={locked ? 'locked' : won ? 'done' : 'open'} onClick={() => setOpen(lesson)}
                      aria-label={`${lesson.title}${locked ? ', bloqueada' : won ? `, ${won} de 3 estrelas` : ''}`}>
                      <Icon name={locked ? 'lock' : won ? 'star' : 'play'} />
                      {won > 0 && <b>{won}</b>}
                    </button>
                    <span className="note-label"><strong>{lesson.title}</strong><small>{lesson.song.title}</small></span>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </div>

      <section className="library">
        <h2>Tocar suas músicas na pista</h2>
        {mine.length ? (
          <ul>
            {mine.map((song) => (
              <li key={song.id}><button onClick={() => setPractice(song)}><Icon name="play" /><strong>{song.title}</strong><span>{song.notes.length} notas, {song.bpm} bpm</span></button></li>
            ))}
          </ul>
        ) : (
          <p>O que você ou um agente criar aparece aqui. <button className="link" onClick={() => setState({ view: 'criar' })}>Criar uma música</button></p>
        )}
      </section>
    </div>
  )
}

export function Practice({ song, onClose }: { song: Song; onClose: () => void }) {
  const instrument = useStore((s) => s.instrument)
  const [level, setLevel] = useState<LevelId | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  if (result) return <ResultPanel title={song.title} result={result} onRetry={() => setResult(null)} onClose={onClose} />
  if (level) return <Highway song={song} instrument={instrument} level={level} onClose={() => setLevel(null)} onFinish={setResult} />
  return (
    <section className="choose">
      <h2>Como quer tocar “{song.title}”?</h2>
      <div className="level-options">
        {levelIds.map((id) => (
          <button key={id} onClick={() => setLevel(id)}><strong>{levels[id].name}</strong><span>{levels[id].about}</span></button>
        ))}
      </div>
      <button className="secondary" onClick={onClose}>Voltar</button>
    </section>
  )
}
