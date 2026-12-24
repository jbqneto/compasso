import { useMemo, useState } from 'react'
import { chordName, noteName, type Note } from '../core/music'
import { parseNotation } from '../core/notation'
import type { Result } from '../core/rhythmGame'
import { finishLesson, useStore } from '../core/store'
import { instruments } from '../instruments'
import type { Press } from '../instruments/instrument'
import { useLiveNotes } from '../instruments/useLiveNotes'
import { Icon } from '../ui/Icon'
import { Highway } from './Highway'
import { lessonSong, type Lesson } from './lessons'
import { ResultPanel } from './ResultPanel'

/** Um alvo é uma nota, um acorde por cifra ou notas juntas. */
type Goal = Note[]
type Step =
  | { kind: 'conhecer'; goal: Goal }
  | { kind: 'ouvir'; goal: Goal; options: Goal[] }
  | { kind: 'achar'; goal: Goal }

const shuffle = <T,>(items: T[]) => items.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v)

function goalsOf(lesson: Lesson): Goal[] {
  const groups = new Map<number, Note[]>()
  for (const note of parseNotation(lesson.teaches, lesson.instrument)) groups.set(note.start, [...(groups.get(note.start) ?? []), note])
  return [...groups.values()]
}

function buildSteps(lesson: Lesson): Step[] {
  const goals = goalsOf(lesson)
  const quiz = shuffle(goals).slice(0, 2)
  return [
    ...goals.map((goal): Step => ({ kind: 'conhecer', goal })),
    ...quiz.map((goal): Step => ({ kind: 'ouvir', goal, options: shuffle([goal, ...shuffle(goals.filter((g) => g !== goal)).slice(0, 2)]) })),
    ...shuffle(goals).slice(0, 2).map((goal): Step => ({ kind: 'achar', goal })),
  ]
}

export function LessonPlayer({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const notation = useStore((s) => s.notation)
  const song = useMemo(() => lessonSong(lesson), [lesson])
  const [queue, setQueue] = useState(() => buildSteps(lesson))
  const [done, setDone] = useState(0)
  const [answer, setAnswer] = useState<'certo' | 'errado' | null>(null)
  const [played, setPlayed] = useState<Press | null>(null)
  const [found, setFound] = useState<number[]>([])
  const [result, setResult] = useState<Result | null>(null)
  const [round, setRound] = useState(0)
  const live = useLiveNotes(lesson.instrument)
  const { Surface } = instruments[lesson.instrument]

  const step = queue[0]
  const nameOf = (goal: Goal) => goal.map((n) => (n.chord ? chordName(n.chord, notation) : noteName(n.pitch, notation))).join(' + ')

  function hear(goal: Goal) {
    goal.forEach((note) => {
      live.play(note)
      setTimeout(() => live.release(note), 1100)
    })
  }

  function next() {
    // Como no Duolingo, o que saiu errado volta no fim da fila.
    setQueue(([first, ...rest]) => (answer === 'errado' ? [...rest, first] : rest))
    if (answer !== 'errado') setDone(done + 1)
    setAnswer(null)
    setPlayed(null)
    setFound([])
  }

  function onPlay(press: Press) {
    live.play(press)
    if (!step || step.kind === 'ouvir' || answer) return
    setPlayed(press)
    const matches = (note: Note) => (note.chord ? note.chord === press.chord : !press.chord && note.pitch === press.pitch)
    if (!step.goal.some(matches)) {
      if (step.kind === 'achar') setAnswer('errado')
      return
    }
    const all = [...new Set([...found, press.pitch])]
    setFound(all)
    if (step.goal.every((n) => n.chord || all.includes(n.pitch))) setAnswer('certo')
  }

  function finish(outcome: Result) {
    if (outcome.stars) finishLesson(lesson.id, outcome.stars)
    setResult(outcome)
  }

  if (result)
    return (
      <ResultPanel
        title={result.stars ? 'Lição concluída' : 'Quase lá'}
        result={result}
        onRetry={() => { setResult(null); setRound(round + 1) }}
        onClose={onClose}
      />
    )
  if (!step) return <Highway key={round} song={song} instrument={lesson.instrument} level={lesson.level} onClose={onClose} onFinish={finish} />

  const showGoal = step.kind === 'conhecer' || (answer === 'errado' && step.kind === 'achar')
  const pending = step.goal.find((n) => n.chord || !found.includes(n.pitch)) ?? step.goal[0]
  const mark = answer === 'certo' && played ? { press: played, kind: 'certo' as const }
    : showGoal ? { press: pending, kind: 'alvo' as const }
    : undefined

  return (
    <section className="lesson">
      <header className="lesson-top">
        <button className="icon-button" onClick={onClose} aria-label="Sair da lição"><Icon name="close" /></button>
        <div className="progress" role="progressbar" aria-label="Progresso da lição" aria-valuemin={0} aria-valuemax={done + queue.length + 1} aria-valuenow={done}>
          <i style={{ scale: `${done / (done + queue.length + 1)} 1` }} />
        </div>
      </header>

      <div className="prompt" key={`${step.kind}-${done}-${queue.length}`}>
        {step.kind === 'conhecer' && <><h2>{step.goal.length > 1 ? 'Estas são' : 'Este é'} <em>{nameOf(step.goal)}</em>. Toque para ouvir.</h2><p>{lesson.tip}</p></>}
        {step.kind === 'achar' && <><h2>Encontre <em>{nameOf(step.goal)}</em></h2><p>{step.goal.length > 1 ? 'Toque as três notas, em qualquer ordem.' : 'Sem dica desta vez.'}</p></>}
        {step.kind === 'ouvir' && (
          <>
            <h2>Qual som é este?</h2>
            <button className="listen" onClick={() => hear(step.goal)}><Icon name="sound" />Ouvir</button>
            <div className="options">
              {step.options.map((option) => (
                <button
                  key={nameOf(option)}
                  className="option"
                  disabled={!!answer}
                  data-mark={answer && option === step.goal ? 'certo' : undefined}
                  onClick={() => { hear(option); setAnswer(option === step.goal ? 'certo' : 'errado') }}
                >
                  {nameOf(option)}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {step.kind !== 'ouvir' && <Surface notation={notation} onPlay={onPlay} onRelease={live.release} mark={mark} sounding={new Set(found.length && step.goal.length > 1 ? found : [])} />}

      <footer className="feedback" data-answer={answer ?? undefined} aria-live="polite">
        {answer && (
          <>
            <p>{answer === 'certo' ? 'Isso mesmo.' : `Era ${nameOf(step.goal)}. Vamos rever daqui a pouco.`}</p>
            <button className="primary" autoFocus onClick={next}>{queue.length === 1 && answer === 'certo' ? 'Ir para a pista' : 'Continuar'}</button>
          </>
        )}
      </footer>
    </section>
  )
}
