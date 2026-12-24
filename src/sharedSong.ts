import { addSong, selectSong } from './core/commands'
import { readSongFile, writeSongFile } from './core/songFile'
import { getMessages, getState, setState } from './core/store'
import { errorText } from './i18n/messages'

/** Opens the song that came in the link (`#song=<encoded song file>`), so it can be sent to another device. */
export function openSharedSong() {
  const text = new URLSearchParams(location.hash.slice(1)).get('song')
  if (!text) return
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const song = readSongFile(JSON.parse(text))
    const content = JSON.stringify(writeSongFile(song))
    // Opening the same link twice must not duplicate the song.
    const existing = getState().songs.find((s) => JSON.stringify(writeSongFile(s)) === content)
    if (existing) selectSong(existing.id)
    else addSong(song)
    setState({ view: 'create' })
  } catch (error) {
    const m = getMessages()
    alert(error instanceof SyntaxError ? m.errors.json : errorText(error, m))
  }
}
