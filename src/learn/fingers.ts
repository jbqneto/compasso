import { isBlack, type Note } from '../core/music'

/** Fingers are numbered from the thumb: 1 to 5 on the piano. On the guitar the left hand counts from the index: 1 to 4. */
export type Finger = number

/**
 * Where the right hand rests before the first note: the key under each finger until the hand has to move.
 * `moves` tells whether it leaves that position later in the song.
 */
export function startingHand(notes: Note[]): { keys: Map<Finger, number>; moves: boolean } {
  const keys = new Map<Finger, number>()
  for (const { finger, pitch } of notes.toSorted((a, b) => a.start - b.start)) {
    if (!finger) continue
    const under = [...keys].find(([, key]) => key === pitch)?.[0]
    if ((keys.has(finger) && keys.get(finger) !== pitch) || (under && under !== finger)) return { keys, moves: true }
    keys.set(finger, pitch)
  }
  // In a still hand, the fingers after the last one used rest on the next white keys.
  for (let finger = Math.max(...keys.keys()) + 1; finger <= 5; finger++) {
    const next = keys.get(finger - 1)! + 1
    keys.set(finger, isBlack(next) ? next + 1 : next)
  }
  return { keys, moves: false }
}

/** Left hand fingers for each chord on the panel, 6th string to 1st, matching `chordShape`. */
export const CHORD_FINGERS: Record<string, string> = {
  C: '-32-1-', D: '---132', Dm: '---231', E: '-231--', Em: '-23---', F: '134211', G: '21---3', A: '--123-', Am: '--231-', Bm: '-13421',
}

/** Touch typing fingers for the keys that play chords. */
export function typingFinger(code: string): { hand: 'left' | 'right'; finger: Finger } {
  const digits = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'].indexOf(code)
  const column = digits >= 0 ? digits : 'QWERTYUIOP'.indexOf(code.replace('Key', ''))
  return { hand: column < 5 ? 'left' : 'right', finger: [5, 4, 3, 2, 2, 2, 2, 3, 4, 5, 5, 5][column] }
}
