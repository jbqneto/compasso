import { useCallback, useEffect, useRef } from 'react'
import { playNote, prepare, unlockAudio } from '../core/audio'
import type { InstrumentId } from '../core/music'
import type { Press } from './instrument'

const keyOf = (press: Press) => press.chord ?? String(press.pitch)

/** Sound of what the person plays live, from press to release. */
export function useLiveNotes(instrument: InstrumentId) {
  const sounding = useRef(new Map<string, () => void>())

  const release = useCallback((press: Press) => {
    sounding.current.get(keyOf(press))?.()
    sounding.current.delete(keyOf(press))
  }, [])

  const play = useCallback((press: Press) => {
    void unlockAudio()
    release(press)
    sounding.current.set(keyOf(press), playNote({ instrument, ...press }))
  }, [instrument, release])

  useEffect(() => {
    const notes = sounding.current
    // Warms up the sounds little by little, without blocking the screen.
    const pitches = Array.from({ length: 37 }, (_, i) => (instrument === 'piano' ? 48 : 40) + i)
    const timer = setInterval(() => {
      const pitch = pitches.shift()
      if (pitch === undefined) clearInterval(timer)
      else void prepare([{ instrument, pitch }])
    }, 30)
    return () => {
      clearInterval(timer)
      notes.forEach((stop) => stop())
      notes.clear()
    }
  }, [instrument])

  return { play, release }
}
