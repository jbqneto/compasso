import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { player } from '../core/audio'
import { addNotes, addSong, changeSong, moveToInstrument, playSong, removeSong, selectSong, stopSong } from '../core/commands'
import { createSong, LIMITS, newId, type Note } from '../core/music'
import { readMusicXml } from '../core/musicXml'
import { readSongFile, writeSongFile } from '../core/songFile'
import { currentSong, undo, useStore } from '../core/store'
import { instruments } from '../instruments'
import type { Press } from '../instruments/instrument'
import { useKeys } from '../instruments/useKeys'
import { useLiveNotes } from '../instruments/useLiveNotes'
import { Practice } from '../learn/Learn'
import { Icon } from '../ui/Icon'
import { AgentPanel } from './AgentPanel'
import { Roll } from './Roll'

const GRID = 0.25
const snap = (beat: number) => Math.round(beat / GRID) * GRID

export function Create() {
  const song = useStore(currentSong)
  const songs = useStore((s) => s.songs)
  const instrument = useStore((s) => s.instrument)
  const notation = useStore((s) => s.notation)
  const playing = useSyncExternalStore(player.subscribe, () => player.playing)
  const [recording, setRecording] = useState(false)
  const [practicing, setPracticing] = useState(false)
  const [message, setMessage] = useState('')
  const [sounding, setSounding] = useState<ReadonlySet<number>>(new Set())
  const taken = useRef<Note[]>([])
  const pressed = useRef(new Map<string, number>())
  const live = useLiveNotes(instrument)
  const { Surface, name } = instruments[instrument]
  const other = instrument === 'piano' ? 'violao' : 'piano'

  /** Mostra ao usuário o motivo quando um comando recusa a mudança. */
  const attempt = (action: () => unknown) => {
    try {
      action()
      setMessage('')
    } catch (error) {
      setMessage((error as Error).message)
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
    taken.current.push({ id: newId(), instrument, start, duration: Math.max(GRID, snap(player.beat()) - start), ...press })
  }

  async function record() {
    taken.current = []
    pressed.current.clear()
    if (await player.play(song, 0, { openEnd: true })) setRecording(true)
  }

  function stop() {
    if (recording) {
      setRecording(false)
      // Quem ainda está com o dedo na tecla também entra na gravação.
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

  const toggle = () => (playing ? stop() : void playSong().catch((error: Error) => setMessage(error.message)))

  useKeys((code) => {
    if (code !== 'Space' || document.activeElement?.closest('button')) return false
    toggle()
    return true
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
      if (file.size > 20_000_000) throw new Error('Arquivo grande demais para uma partitura.')
      const text = await file.text()
      if (text.startsWith('PK')) throw new Error('Este .mxl está compactado. No editor de partituras, exporte como MusicXML sem compressão (.musicxml).')
      addSong(file.name.endsWith('.json') ? readSongFile(JSON.parse(text)) : readMusicXml(text, instrument))
      setMessage('')
    } catch (error) {
      setMessage(error instanceof SyntaxError ? 'Este .json está incompleto ou malformado.' : (error as Error).message)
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
          aria-label="Título da música"
          defaultValue={song.title}
          maxLength={120}
          onBlur={(e) => e.target.value !== song.title && attempt(() => changeSong({ title: e.target.value }))}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <select aria-label="Abrir outra música" value={song.id} onChange={(e) => selectSong(e.target.value)}>
          {songs.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
        <button className="icon-button" onClick={() => addSong(createSong(`Música ${songs.length + 1}`))} aria-label="Nova música" title="Nova música"><Icon name="plus" /></button>
        <label className="icon-button" title="Importar MusicXML ou .json">
          <Icon name="file" />
          <input type="file" accept=".musicxml,.xml,.mxl,.json" aria-label="Importar MusicXML ou .json" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importFile(file); e.target.value = '' }} />
        </label>
        <button className="icon-button" onClick={exportFile} disabled={!song.notes.length} aria-label="Salvar em arquivo" title="Salvar em arquivo"><Icon name="save" /></button>
        <button className="icon-button" onClick={undo} aria-label="Desfazer" title="Desfazer (Ctrl+Z)"><Icon name="undo" /></button>
        <button className="icon-button" onClick={() => { removeSong(); setMessage('Música apagada. Use desfazer para trazê-la de volta.') }} aria-label="Apagar música" title="Apagar música"><Icon name="trash" /></button>
      </div>

      <div className="transport">
        <button className="primary" onClick={toggle} disabled={!playing && !song.notes.length}><Icon name={playing ? 'stop' : 'play'} />{playing ? 'Parar' : 'Tocar'}</button>
        <button className="secondary record" onClick={record} disabled={playing} data-on={recording || undefined}><Icon name="record" />{recording ? 'Gravando' : 'Gravar'}</button>
        <label className="field">bpm
          <input key={`${song.id}-${song.bpm}`} type="number" min={LIMITS.minBpm} max={LIMITS.maxBpm} defaultValue={song.bpm} disabled={playing}
            onBlur={(e) => Number(e.target.value) !== song.bpm && attempt(() => changeSong({ bpm: Number(e.target.value) }))}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
        <label className="field">compasso
          <select value={song.beatsPerBar} disabled={playing} onChange={(e) => attempt(() => changeSong({ beatsPerBar: Number(e.target.value) }))}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1} {i ? 'tempos' : 'tempo'}</option>)}
          </select>
        </label>
        <button className="secondary" disabled={playing || !song.notes.some((n) => n.instrument === other)} onClick={() => attempt(() => moveToInstrument(instrument))}>Passar tudo para {name.toLowerCase()}</button>
        <button className="secondary" disabled={!song.notes.length} onClick={() => { stop(); setPracticing(true) }}>Treinar na pista</button>
      </div>

      <p className="message" role="status">{message}</p>
      <Roll song={song} instrument={instrument} notation={notation} attempt={attempt} />
      <Surface notation={notation} onPlay={onPlay} onRelease={onRelease} sounding={sounding} />
      <AgentPanel />
    </div>
  )
}
