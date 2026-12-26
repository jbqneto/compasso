import { useRef, useState } from 'react'
import { renderSong } from '../core/audio'
import { encodeMp3, encodeWav } from '../core/audioFile'
import type { Song } from '../core/music'
import { writeSongFile } from '../core/songFile'
import { useMessages } from '../core/store'
import { Icon } from '../ui/Icon'

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  // Some browsers only read the file after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Download button of the editor. Its menu offers the audio, to listen anywhere, and the project, to edit later. */
export function DownloadMenu({ song }: { song: Song }) {
  const m = useMessages().download
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'idle' | 'mp3' | 'wav' | 'failed'>('idle')
  const busy = state === 'mp3' || state === 'wav'
  const name = song.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'compasso'

  async function saveAudio(format: 'mp3' | 'wav') {
    if (busy) return
    setState(format)
    try {
      const audio = await renderSong(song)
      download(format === 'mp3' ? await encodeMp3(audio) : encodeWav(audio), `${name}.${format}`)
      setState('idle')
      menu.current?.hidePopover()
    } catch (error) {
      console.error(error)
      setState('failed')
    }
  }

  function saveProject() {
    download(new Blob([JSON.stringify(writeSongFile(song), null, 2)], { type: 'application/json' }), `${name}.json`)
    menu.current?.hidePopover()
  }

  /** Opens right under the button, inside the page. */
  function onToggle(e: React.ToggleEvent<HTMLDivElement>) {
    if (e.newState !== 'open') return
    const { bottom, right } = button.current!.getBoundingClientRect()
    const left = Math.min(right, document.documentElement.clientWidth - 14) - e.currentTarget.offsetWidth
    e.currentTarget.style.top = `${bottom + scrollY + 8}px`
    e.currentTarget.style.left = `${Math.max(14, left)}px`
    e.currentTarget.querySelector('button')!.focus({ preventScroll: true })
  }

  return (
    <>
      <button ref={button} className="icon-button" popoverTarget="download-menu" disabled={!song.notes.length} aria-label={m.title} title={m.title}><Icon name="save" /></button>
      <div ref={menu} id="download-menu" className="download-menu" popover="auto" role="group" aria-label={m.title} onToggle={onToggle}>
        <button aria-disabled={busy} onClick={() => void saveAudio('mp3')}><strong>MP3</strong><span>{state === 'mp3' ? m.working : m.mp3}</span></button>
        <button aria-disabled={busy} onClick={() => void saveAudio('wav')}><strong>WAV</strong><span>{state === 'wav' ? m.working : m.wav}</span></button>
        <button onClick={saveProject}><strong>JSON</strong><span>{m.json}</span></button>
        <p role="status">{state === 'failed' && m.failed}</p>
      </div>
    </>
  )
}
