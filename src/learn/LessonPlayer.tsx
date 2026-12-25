import { useMemo, useState } from 'react'
import { chordName, noteName, type Note } from '../core/music'
import { parseNotation } from '../core/notation'
import type { Result } from '../core/rhythmGame'
import { finishLesson, useMessages, useNoteNames, useStore } from '../core/store'
import { instruments } from '../instruments'
import type { Press } from '../instruments/instrument'
import { useKeys } from '../instruments/useKeys'
import { useLiveNotes } from '../instruments/useLiveNotes'
import { Icon } from '../ui/Icon'
import { KeyHint } from '../ui/KeyHint'
import { Highway } from './Highway'
import { lessonSong, type Lesson } from './lessons'
import { Position } from './Position'
import { ResultPanel } from './ResultPanel'

/** A goal is a note, a chord symbol or notes together. */
type Goal = Note[]
type Step =
  | { kind: 'meet'; goal: Goal }
  | { kind: 'listen'; goal: Goal; options: Goal[] }
  | { kind: 'find'; goal: Goal }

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
    ...goals.map((goal): Step => ({ kind: 'meet', goal })),
    ...quiz.map((goal): Step => ({ kind: 'listen', goal, options: shuffle([goal, ...shuffle(goals.filter((g) => g !== goal)).slice(0, 2)]) })),
    ...shuffle(goals).slice(0, 2).map((goal): Step => ({ kind: 'find', goal })),
  ]
}

export function LessonPlayer({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const names = useNoteNames()
  const all = useMessages()
  const m = all.lesson
  const text = all.lessons[lesson.id]
  const song = useMemo(() => lessonSong(lesson, text.song), [lesson, text])
  const [queue, setQueue] = useState(() => buildSteps(lesson))
  const hands = useStore((s) => s.hands)
  const [placed, setPlaced] = useState(false)
  const [done, setDone] = useState(0)
  const [answer, setAnswer] = useState<'correct' | 'wrong' | null>(null)
  const [played, setPlayed] = useState<Press | null>(null)
  const [found, setFound] = useState<number[]>([])
  const [result, setResult] = useState<Result | null>(null)
  const [round, setRound] = useState(0)
  const live = useLiveNotes(lesson.instrument)
  const { Surface, arrange } = instruments[lesson.instrument]
  // The same computer keys from the first question to the highway.
  const lanes = useMemo(() => arrange(song.notes.filter((n) => n.instrument === lesson.instrument)).lanes, [arrange, song, lesson])

  const step = queue[0]
  const nameOf = (goal: Goal) => goal.map((n) => (n.chord ? chordName(n.chord, names) : noteName(n.pitch, names))).join(' + ')

  function hear(goal: Goal) {
    goal.forEach((note) => {
      live.play(note)
      setTimeout(() => live.release(note), 1100)
    })
  }

  /** The key that answers is the one that plays the note; when some option has none, all of them are numbered. */
  function answerKeys(options: Goal[]) {
    const own = options.map((goal) => (goal.length === 1 ? lanes.find((l) => (goal[0].chord ? l.chord === goal[0].chord : !l.chord && l.pitch === goal[0].pitch)) : undefined))
    return options.map((_, i) => (own.every((lane) => lane) ? { code: own[i]!.code, label: own[i]!.keyLabel } : { code: `Digit${i + 1}`, label: String(i + 1) }))
  }

  function choose(option: Goal) {
    if (answer || step?.kind !== 'listen') return
    hear(option)
    setAnswer(option === step.goal ? 'correct' : 'wrong')
  }

  useKeys((code) => {
    // The highway and the result have their own keys.
    if (result || !step) return false
    if (code === 'Escape') return onClose(), true
    if (!placed || step.kind !== 'listen') return false
    if (code === 'Space') return hear(step.goal), true
    const chosen = answerKeys(step.options).findIndex((k) => k.code === code)
    if (chosen >= 0) choose(step.options[chosen])
    return chosen >= 0
  }, () => {})

  function next() {
    // What went wrong comes back at the end of the queue.
    setQueue(([first, ...rest]) => (answer === 'wrong' ? [...rest, first] : rest))
    if (answer !== 'wrong') setDone(done + 1)
    setAnswer(null)
    setPlayed(null)
    setFound([])
  }

  function onPlay(press: Press) {
    live.play(press)
    if (!step || step.kind === 'listen' || answer) return
    setPlayed(press)
    // Asked by name alone, the note is right in any octave.
    const anyOctave = step.kind === 'find' && step.goal.length === 1
    const matches = (note: Note) => (note.chord ? note.chord === press.chord : !press.chord && (anyOctave ? (note.pitch - press.pitch) % 12 === 0 : note.pitch === press.pitch))
    const hit = step.goal.find(matches)
    if (!hit) {
      if (step.kind === 'find') setAnswer('wrong')
      return
    }
    const reached = [...new Set([...found, hit.pitch])]
    setFound(reached)
    if (step.goal.every((n) => n.chord || reached.includes(n.pitch))) setAnswer('correct')
  }

  function finish(outcome: Result) {
    if (outcome.stars) finishLesson(lesson.id, outcome.stars)
    setResult(outcome)
  }

  if (result)
    return (
      <ResultPanel
        title={result.stars ? m.complete : m.almost}
        result={result}
        onRetry={() => { setResult(null); setRound(round + 1) }}
        onClose={onClose}
      />
    )
  if (!step) return <Highway key={round} song={song} instrument={lesson.instrument} level={lesson.level} onClose={onClose} onFinish={finish} />

  const fingers = step.goal.flatMap((g) => (lesson.instrument === 'piano' && hands !== 'touch' ? song.notes.find((n) => n.instrument === 'piano' && n.pitch === g.pitch)?.finger ?? [] : []))
  const showGoal = step.kind === 'meet' || (answer === 'wrong' && step.kind === 'find')
  const pending = step.goal.find((n) => n.chord || !found.includes(n.pitch)) ?? step.goal[0]
  const mark = answer === 'correct' && played ? { press: played, kind: 'correct' as const }
    : showGoal ? { press: pending, kind: 'target' as const }
    : undefined

  return (
    <section className="lesson">
      <header className="lesson-top">
        <button className="icon-button" onClick={onClose} aria-label={m.leave}><Icon name="close" /><KeyHint>Esc</KeyHint></button>
        <div className="progress" role="progressbar" aria-label={m.progress} aria-valuemin={0} aria-valuemax={done + queue.length + 1} aria-valuenow={done}>
          <i style={{ scale: `${done / (done + queue.length + 1)} 1` }} />
        </div>
      </header>

      {!placed ? <Position lesson={lesson} song={song} onReady={() => setPlaced(true)} /> : <>
      <div className="prompt" key={`${step.kind}-${done}-${queue.length}`}>
        {step.kind === 'meet' && <><h2>{m.meet(step.goal.length > 1)} <em>{nameOf(step.goal)}</em>. {m.meetEnd}</h2><p>{text.tip}{fingers.length > 0 && <> <strong>{m.fingers(fingers)}</strong></>}</p></>}
        {step.kind === 'find' && <><h2>{m.find} <em>{nameOf(step.goal)}</em></h2><p>{step.goal.length > 1 ? m.findMany : m.findOne}</p></>}
        {step.kind === 'listen' && (
          <>
            <h2>{m.which}</h2>
            <button className="listen" onClick={() => hear(step.goal)}><Icon name="sound" />{m.listen}<KeyHint>{all.space}</KeyHint></button>
            <div className="options">
              {step.options.map((option, i) => (
                <button
                  key={nameOf(option)}
                  className="option"
                  disabled={!!answer}
                  data-mark={answer && option === step.goal ? 'correct' : undefined}
                  onClick={() => choose(option)}
                >
                  {nameOf(option)}<KeyHint>{answerKeys(step.options)[i].label}</KeyHint>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {step.kind !== 'listen' && <Surface first={lanes[0].pitch} names={names} onPlay={onPlay} onRelease={live.release} onPedal={live.pedal} mark={mark} sounding={new Set(found.length && step.goal.length > 1 ? found : [])} />}

      <footer className="feedback" data-answer={answer ?? undefined} aria-live="polite">
        {answer && (
          <>
            <p>{answer === 'correct' ? m.correct : m.wrong(nameOf(step.goal))}</p>
            <button className="primary" autoFocus onClick={next}>{queue.length === 1 && answer === 'correct' ? m.toHighway : m.next}<KeyHint>Enter</KeyHint></button>
          </>
        )}
      </footer>
      </>}
    </section>
  )
}
