import { useCallback, useEffect, useRef } from 'react'
import { playNote, prepare, unlockAudio } from '../core/audio'
import type { InstrumentId } from '../core/music'
import type { Press } from './instrument'

const keyOf = (press: Press) => press.chord ?? String(press.pitch)

/** Sound of what the person plays live, from press to release. */
export function useLiveNotes(instrument: InstrumentId) {
  const sounding = useRef(new Map<string, () => void>())
  /** Notes let go while the pedal is down: they ring until it comes up. */
  const sustained = useRef(new Map<string, () => void>())
  const pedalDown = useRef(false)

  const release = useCallback((press: Press) => {
    const key = keyOf(press)
    const stop = sounding.current.get(key)
    if (!stop) return
    sounding.current.delete(key)
    if (pedalDown.current) sustained.current.set(key, stop)
    else stop()
  }, [])

  const play = useCallback((press: Press) => {
    void unlockAudio()
    // Striking a string that is still ringing replaces its sound.
    for (const notes of [sounding.current, sustained.current]) {
      notes.get(keyOf(press))?.()
      notes.delete(keyOf(press))
    }
    const { velocity = 0.75 } = press
    sounding.current.set(keyOf(press), playNote({ instrument, ...press }, undefined, undefined, 0.15 + 0.6 * velocity, velocity))
  }, [instrument])

  const pedal = useCallback((down: boolean) => {
    pedalDown.current = down
    if (down) return
    sustained.current.forEach((stop) => stop())
    sustained.current.clear()
  }, [])

  useEffect(() => {
    const [notes, ringing] = [sounding.current, sustained.current]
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
      ringing.forEach((stop) => stop())
      ringing.clear()
    }
  }, [instrument])

  return { play, release, pedal }
}
