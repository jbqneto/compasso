import { useEffect, useRef, useState } from 'react'
import { player } from '../core/audio'
import { addNotes, changeNote, removeNotes } from '../core/commands'
import { chordName, colorOf, endOf, isBlack, newId, noteName, parseChord, type InstrumentId, type Notation, type Note, type Song } from '../core/music'
import { CHORDS } from '../instruments/guitar'

const BEAT = 44
const ROW = 17
const HEAD = 34
const HIGH = 88
const LOW = 33
const ROWS = Array.from({ length: HIGH - LOW + 1 }, (_, i) => HIGH - i)

interface Props {
  song: Song
  instrument: InstrumentId
  notation: Notation
  attempt: (action: () => unknown) => void
}

export function Roll({ song, instrument, notation, attempt }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const playhead = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0.5)
  const [chord, setChord] = useState(CHORDS[0])
  const [draft, setDraft] = useState<Note | null>(null)
  const beats = Math.max(Math.ceil(32 / song.beatsPerBar), Math.ceil(endOf(song.notes) / song.beatsPerBar) + 2) * song.beatsPerBar

  useEffect(() => {
    const own = song.notes.filter((n) => n.instrument === instrument && !n.chord)
    const middle = own.length ? own.reduce((sum, n) => sum + n.pitch, 0) / own.length : instrument === 'piano' ? 67 : 55
    scroller.current!.scrollTo({ top: (HIGH - middle) * ROW - 110, left: 0 })
  }, [song.id, instrument])

  useEffect(() => {
    let frame = 0
    const follow = () => {
      const line = playhead.current!
      const box = scroller.current!
      line.hidden = !player.playing
      if (player.playing) {
        const x = Math.max(0, player.beat() * BEAT)
        line.style.translate = `${x}px 0`
        if (x > box.scrollLeft + box.clientWidth * 0.75 || x < box.scrollLeft) box.scrollLeft = x - 80
        frame = requestAnimationFrame(follow)
      }
    }
    const start = () => {
      cancelAnimationFrame(frame)
      follow()
    }
    start()
    const unsubscribe = player.subscribe(start)
    return () => {
      cancelAnimationFrame(frame)
      unsubscribe()
    }
  }, [])

  const beatAt = (e: React.PointerEvent) => (e.clientX - e.currentTarget.getBoundingClientRect().left) / BEAT

  function begin(e: React.PointerEvent, chordRow: boolean) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.block')) return
    const box = e.currentTarget.getBoundingClientRect()
    const start = Math.floor(beatAt(e) / step) * step
    const pitch = chordRow ? 48 + parseChord(chord).bass : HIGH - Math.floor((e.clientY - box.top) / ROW)
    if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId)
    setDraft({ id: newId(), instrument, start, duration: chordRow ? song.beatsPerBar : step, pitch, ...(chordRow && { chord }) })
  }

  function stretched(note: Note, e: React.PointerEvent): Note {
    const duration = Math.max(step, Math.ceil(beatAt(e) / step) * step - note.start)
    return { ...note, duration: note.chord ? Math.max(note.duration, duration) : duration }
  }

  function commit(e: React.PointerEvent) {
    // O último movimento pode ainda não ter sido desenhado; a posição de soltar é a que vale.
    if (draft) attempt(() => addNotes([stretched(draft, e)]))
    setDraft(null)
  }

  function onKey(e: React.KeyboardEvent, note: Note) {
    const move: Record<string, Partial<Note>> = {
      ArrowLeft: e.shiftKey ? { duration: Math.max(step, note.duration - step) } : { start: Math.max(0, note.start - step) },
      ArrowRight: e.shiftKey ? { duration: note.duration + step } : { start: note.start + step },
      ...(!note.chord && { ArrowUp: { pitch: note.pitch + 1 }, ArrowDown: { pitch: note.pitch - 1 } }),
    }
    if (e.key === 'Delete' || e.key === 'Backspace') attempt(() => removeNotes((n) => n.id === note.id))
    else if (move[e.key]) attempt(() => changeNote(note.id, move[e.key]))
    else return
    e.preventDefault()
  }

  const block = (note: Note) => {
    const label = note.chord ? chordName(note.chord, notation) : noteName(note.pitch, notation)
    return (
      <button
        key={note.id}
        className="block"
        data-other={note.instrument !== instrument || undefined}
        data-draft={note === draft || undefined}
        tabIndex={note.instrument === instrument ? 0 : -1}
        style={{
          left: note.start * BEAT + 1,
          width: Math.max(8, note.duration * BEAT - 2),
          top: note.chord ? 3 : (HIGH - note.pitch) * ROW + 1,
          '--note': colorOf(note.chord ? parseChord(note.chord).root : note.pitch),
        } as React.CSSProperties}
        aria-label={`${label}, batida ${note.start + 1}, duração ${note.duration}. Clique para remover.`}
        title={`${label}: clique para remover`}
        onClick={(e) => e.detail > 0 && attempt(() => removeNotes((n) => n.id === note.id))}
        onKeyDown={(e) => onKey(e, note)}
      >
        {label}
      </button>
    )
  }

  const shown = [...song.notes, ...(draft ? [draft] : [])]
  const pointer = (chordRow: boolean) => ({
    onPointerDown: (e: React.PointerEvent) => begin(e, chordRow),
    onPointerMove: (e: React.PointerEvent) => draft && setDraft(stretched(draft, e)),
    onPointerUp: commit,
    onPointerCancel: () => setDraft(null),
  })

  return (
    <section className="roll" aria-label="Editor de notas">
      <div className="roll-tools">
        <label className="field">grade
          <select value={step} onChange={(e) => setStep(Number(e.target.value))}>
            <option value={1}>1 tempo</option><option value={0.5}>½ tempo</option><option value={0.25}>¼ de tempo</option>
          </select>
        </label>
        <label className="field">acorde da faixa
          <select value={chord} onChange={(e) => setChord(e.target.value)}>
            {[...CHORDS, 'B7', 'E7', 'A7', 'D7', 'G7', 'Dm7', 'Am7', 'Cmaj7', 'Fmaj7'].map((c) => <option key={c} value={c}>{chordName(c, notation)}</option>)}
          </select>
        </label>
        <span className="hint">Clique para criar, arraste para alongar, clique na nota para remover. Com o teclado, as setas movem a nota.</span>
      </div>
      <div className="roll-scroll" ref={scroller} style={{ '--beat': `${BEAT}px`, '--row': `${ROW}px`, '--bar': `${BEAT * song.beatsPerBar}px`, '--head': `${HEAD}px` } as React.CSSProperties}>
        <div className="roll-names" aria-hidden="true">
          <span className="corner">acordes</span>
          {ROWS.map((pitch) => <span key={pitch} data-black={isBlack(pitch) || undefined} data-c={pitch % 12 === 0 || undefined}>{noteName(pitch, notation)}{pitch % 12 === 0 ? Math.floor(pitch / 12) - 1 : ''}</span>)}
        </div>
        <div className="roll-body" style={{ width: beats * BEAT }}>
          <div className="chord-row" {...pointer(true)}>{shown.filter((n) => n.chord).map(block)}</div>
          <div className="grid" style={{ height: ROWS.length * ROW }} {...pointer(false)}>
            {ROWS.map((pitch, i) => isBlack(pitch) && <i key={pitch} className="shade" style={{ top: i * ROW }} />)}
            {shown.filter((n) => !n.chord).map(block)}
          </div>
          <div className="playhead" ref={playhead} hidden />
        </div>
      </div>
    </section>
  )
}
