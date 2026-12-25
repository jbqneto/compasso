import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { player } from '../core/audio'
import { addNotes, addSong, changeSong, moveToInstrument, playSong, removeSong, selectSong, stopSong } from '../core/commands'
import { createSong, LIMITS, newId, type Note } from '../core/music'
import { readMusicXml } from '../core/musicXml'
import { readSongFile, writeSongFile } from '../core/songFile'
import { AppError, errorText } from '../i18n/messages'
import { currentSong, undo, useMessages, useNoteNames, useStore } from '../core/store'
import { instruments } from '../instruments'
import type { Press } from '../instruments/instrument'
import { useKeys } from '../instruments/useKeys'
import { useLiveNotes } from '../instruments/useLiveNotes'
import { Practice } from '../learn/Learn'
import { Icon } from '../ui/Icon'
import { KeyHint } from '../ui/KeyHint'
import { Roll } from './Roll'

const GRID = 0.25
const snap = (beat: number) => Math.round(beat / GRID) * GRID

export function Create() {
  const song = useStore(currentSong)
  const songs = useStore((s) => s.songs)
  const instrument = useStore((s) => s.instrument)
  const names = useNoteNames()
  const all = useMessages()
  const m = all.create
  const playing = useSyncExternalStore(player.subscribe, () => player.playing)
  const [recording, setRecording] = useState(false)
  const [practicing, setPracticing] = useState(false)
  const [message, setMessage] = useState('')
  const [sounding, setSounding] = useState<ReadonlySet<number>>(new Set())
  const taken = useRef<Note[]>([])
  const pressed = useRef(new Map<string, number>())
  const live = useLiveNotes(instrument)
  const { Surface } = instruments[instrument]
  const other = instrument === 'piano' ? 'guitar' : 'piano'

  /** Shows the person why a command refused the change. */
  const attempt = (action: () => unknown) => {
    try {
      action()
      setMessage('')
    } catch (error) {
      setMessage(errorText(error, all))
    }
  }

  useEffect(() => {
    if (!playing) {
      setSounding(new Set())
      return
    }
    let frame = 0
    let last = ''
    const loop = () => {
      const beat = player.beat()
      const pitches = song.notes
        .filter((n) => n.instrument === instrument && n.start <= beat && n.start + n.duration > beat)
        .flatMap((n) => instruments[instrument].voicing(n))
      if (pitches.join() !== last) {
        last = pitches.join()
        setSounding(new Set(pitches))
      }
      frame = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(frame)
  }, [playing, song, instrument])

  function onPlay(press: Press) {
    live.play(press)
    if (recording) pressed.current.set(press.chord ?? String(press.pitch), player.beat())
  }

  function onRelease(press: Press) {
    live.release(press)
    const key = press.chord ?? String(press.pitch)
    const from = pressed.current.get(key)
    pressed.current.delete(key)
    if (!recording || from === undefined || snap(from) < 0) return
    const start = snap(from)
    taken.current.push({ id: newId(), instrument, start, duration: Math.max(GRID, snap(player.beat()) - start), pitch: press.pitch, ...(press.chord && { chord: press.chord }) })
  }

  async function record() {
    taken.current = []
    pressed.current.clear()
    if (await player.play(song, 0, { openEnd: true })) setRecording(true)
  }

  function stop() {
    if (recording) {
      setRecording(false)
      // Keys still held down are part of the recording too.
      const end = snap(player.beat())
      pressed.current.forEach((from, key) => {
        if (snap(from) < 0) return
        const isChord = Number.isNaN(Number(key))
        const pitch = isChord ? instruments[instrument].voicing({ chord: key, pitch: 0 })[0] : Number(key)
        taken.current.push({ id: newId(), instrument, start: snap(from), duration: Math.max(GRID, end - snap(from)), pitch, ...(isChord && { chord: key }) })
      })
      pressed.current.clear()
      if (taken.current.length) attempt(() => addNotes(taken.current))
    }
    stopSong()
  }

  const toggle = () => (playing ? stop() : void playSong().catch((error) => setMessage(errorText(error, all))))

  useKeys((code) => {
    if (practicing) return false
    if (code === 'Escape' && playing) return stop(), true
    // Always play or stop, even with the focus on a button: Enter is what presses it.
    if (code === 'Space') toggle()
    return code === 'Space'
  }, () => {})

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || (e.target as HTMLElement).closest('input')) return
      e.preventDefault()
      undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  async function importFile(file: File) {
    try {
      if (file.size > 20_000_000) throw new AppError((t) => t.errors.fileSize)
      const text = await file.text()
      if (text.startsWith('PK')) throw new AppError((t) => t.errors.compressed)
      addSong(file.name.endsWith('.json') ? readSongFile(JSON.parse(text)) : readMusicXml(text, instrument, all.importedScore))
      setMessage('')
    } catch (error) {
      setMessage(error instanceof SyntaxError ? all.errors.json : errorText(error, all))
    }
  }

  function exportFile() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(writeSongFile(song), null, 2)], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: `${song.title.replace(/[^\p{L}\p{N} _-]/gu, '')}.json` })
    link.click()
    URL.revokeObjectURL(url)
  }

  if (practicing) return <Practice song={song} onClose={() => setPracticing(false)} />

  return (
    <div className="create">
      <div className="song-bar">
        <input
          key={song.id + song.title}
          className="song-title"
          aria-label={m.songTitle}
          defaultValue={song.title}
          maxLength={120}
          onBlur={(e) => e.target.value !== song.title && attempt(() => changeSong({ title: e.target.value }))}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <select aria-label={m.open} value={song.id} onChange={(e) => selectSong(e.target.value)}>
          {songs.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
        <button className="icon-button" onClick={() => addSong(createSong(all.newSong(songs.length + 1)))} aria-label={m.add} title={m.add}><Icon name="plus" /></button>
        <label className="icon-button" title={m.import}>
          <Icon name="file" />
          <input type="file" accept=".musicxml,.xml,.mxl,.json" aria-label={m.import} onChange={(e) => { const file = e.target.files?.[0]; if (file) void importFile(file); e.target.value = '' }} />
        </label>
        <button className="icon-button" onClick={exportFile} disabled={!song.notes.length} aria-label={m.save} title={m.save}><Icon name="save" /></button>
        <button className="icon-button" onClick={undo} aria-label={m.undo} title={`${m.undo} (Ctrl+Z)`}><Icon name="undo" /></button>
        <button className="icon-button" onClick={() => { removeSong(); setMessage(m.removed) }} aria-label={m.remove} title={m.remove}><Icon name="trash" /></button>
      </div>

      <div className="transport">
        <button className="primary" onClick={toggle} disabled={!playing && !song.notes.length}><Icon name={playing ? 'stop' : 'play'} />{playing ? m.stop : m.play}<KeyHint>{all.space}</KeyHint></button>
        <button className="secondary record" onClick={record} disabled={playing} data-on={recording || undefined}><Icon name="record" />{recording ? m.recording : m.record}</button>
        <label className="field">bpm
          <input key={`${song.id}-${song.bpm}`} type="number" min={LIMITS.minBpm} max={LIMITS.maxBpm} defaultValue={song.bpm} disabled={playing}
            onBlur={(e) => Number(e.target.value) !== song.bpm && attempt(() => changeSong({ bpm: Number(e.target.value) }))}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
        <label className="field">{m.meter}
          <select value={song.beatsPerBar} disabled={playing} onChange={(e) => attempt(() => changeSong({ beatsPerBar: Number(e.target.value) }))}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{m.beats(i + 1)}</option>)}
          </select>
        </label>
        <button className="secondary" disabled={playing || !song.notes.some((n) => n.instrument === other)} onClick={() => attempt(() => moveToInstrument(instrument))}>{m.moveAll(all.instruments[instrument].toLowerCase())}</button>
        <button className="secondary" disabled={!song.notes.length} onClick={() => { stop(); setPracticing(true) }}>{m.practice}</button>
      </div>

      <p className="message" role="status">{message}</p>
      <Roll song={song} instrument={instrument} names={names} attempt={attempt} />
      <Surface names={names} onPlay={onPlay} onRelease={onRelease} onPedal={live.pedal} sounding={sounding} />
    </div>
  )
}
