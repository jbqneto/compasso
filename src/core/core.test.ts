// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { instruments } from '../instruments'
import { chordShape } from '../instruments/guitar'
import { frequency, guitarTone, pianoTone } from '../instruments/synth'
import { CHORD_FINGERS, startingHand } from '../learn/fingers'
import { lessons, lessonSong } from '../learn/lessons'
import { addSong } from './commands'
import { endOf, parsePitch } from './music'
import { encodeWav, toInt16 } from './audioFile'
import { readMusicXml } from './musicXml'
import { parseNotation, writeNotation } from './notation'
import { RhythmGame, type Target } from './rhythmGame'
import { nearest } from './recordings'
import { readSongFile, writeSongFile } from './songFile'
import { currentSong, fromV1, getState } from './store'
import { readCode } from '../bridge'
import { openSharedSong } from '../sharedSong'
import { errorText, messages } from '../i18n/messages'
import { nearestBox } from '../ui/keyboard'

const target = (time: number, lane = 0): Target => ({ time, lane, duration: 0.5, label: '', color: '', pitches: [60], state: 'pending' })

describe('notation', () => {
  it('reads notes, rests, chords and jumps', () => {
    const notes = parseNotation('C4 -:0.5 E4+G4:2 | [Am/G]:4 @0 Bb3:.5', 'piano')
    expect(notes.map((n) => [n.pitch, n.start, n.duration, n.chord])).toEqual([
      [60, 0, 1, undefined], [64, 1.5, 2, undefined], [67, 1.5, 2, undefined], [55, 3.5, 4, 'Am/G'], [58, 0, 0.5, undefined],
    ])
  })
  it('returns the same song after writing and reading', () => {
    const text = 'C4:1 E4+G4:2 [Am]:4 @1 F#3:0.25'
    const plain = (t: string) => parseNotation(t, 'guitar').map(({ id: _id, ...n }) => n).sort((a, b) => a.start - b.start || a.pitch - b.pitch)
    expect(plain(writeNotation(parseNotation(text, 'guitar')))).toEqual(plain(text))
  })
  it('tells which item is wrong', () => {
    expect(() => parseNotation('C4 D4 H4:1', 'piano')).toThrow(/Item 3 \("H4:1"\), at beat 2/)
    expect(() => parseNotation('C4:abc', 'piano')).toThrow(/Invalid number/)
    expect(() => parseNotation('[Xm]', 'piano')).toThrow(/Invalid chord/)
  })
  it('refuses malformed arguments from the agent', () => {
    expect(() => readSongFile({ title: 'x', bpm: 90, parts: [{ instrument: 'flute', notes: 'C4' }] })).toThrow(/instrument/)
    expect(() => readSongFile({ title: 'x', bpm: 90, parts: [] })).toThrow(/parts/)
    expect(writeSongFile(readSongFile({ title: 'x', bpm: 90, parts: [{ instrument: 'piano', notes: 'C4:1' }] })).parts[0].notes).toBe('C4:1')
  })
})

describe('rhythm game', () => {
  it('hits the nearest note and ignores one already played', () => {
    const game = new RhythmGame([target(1), target(1.2)], 0.15)
    expect(game.press(0, 1.18)?.target.time).toBe(1.2)
    expect(game.press(0, 1.05)?.target.time).toBe(1)
    expect(game.press(0, 1.05)).toBeNull()
  })
  it('multiplies every ten hits and resets on a miss', () => {
    const game = new RhythmGame(Array.from({ length: 12 }, (_, i) => target(i)), 0.1)
    for (let i = 0; i < 11; i++) game.press(0, i)
    expect(game.multiplier).toBe(2)
    game.update(20)
    expect(game.combo).toBe(0)
    expect(game.result()).toMatchObject({ hits: 11, total: 12, stars: 3, bestCombo: 11 })
  })
})

describe('instruments', () => {
  it('builds the well known open chords', () => {
    const shape = (c: string) => chordShape(c).map((f) => f ?? 'x').join('')
    expect(['C', 'D', 'Dm', 'E', 'Em', 'F', 'G', 'A', 'Am', 'Bm', 'C/E'].map(shape)).toEqual([
      'x32010', 'xx0232', 'xx0231', '022100', '022000', '133211', '320003', 'x02220', 'x02210', 'x24432', '032010',
    ])
  })
  it.each([['piano', pianoTone], ['guitar', guitarTone]] as const)('%s sounds in tune', (_name, tone) => {
    for (const pitch of [40, 52, 64, 76]) {
      const rate = 48000
      const wave = tone(pitch, rate).slice(rate * 0.2, rate * 0.5)
      const period = rate / frequency(pitch)
      // Several wave cycles add up the error and make the measure precise.
      const cycles = 12
      const score = (lag: number) => {
        let sum = 0
        const base = Math.floor(lag)
        const mix = lag - base
        for (let i = 0; i < 6000; i++) sum += wave[i] * (wave[i + base] * (1 - mix) + wave[i + base + 1] * mix)
        return sum
      }
      let best = { cents: 0, value: -Infinity }
      for (let cents = -40; cents <= 40; cents++) {
        const value = score(cycles * period * 2 ** (-cents / 1200))
        if (value > best.value) best = { cents, value }
      }
      expect(Math.abs(best.cents), `pitch ${pitch}`).toBeLessThanOrEqual(8)
    }
  })
})

describe('recordings', () => {
  const files = Object.keys(import.meta.glob('/public/sounds/*/*.mp3'))
  it.each(Object.values(instruments))('$id: files exist and cover the range without stretching too far', ({ id, recordings }) => {
    for (const name of recordings) expect(files).toContain(`/public/sounds/${id}/${name.replace('#', 's')}.mp3`)
    const roots = recordings.map(parsePitch)
    const [low, high] = id === 'piano' ? [21, 108] : [40, 81]
    for (let pitch = low; pitch <= high; pitch++) expect(Math.abs(nearest(pitch, roots) - pitch)).toBeLessThanOrEqual(3)
  })
})

describe('lessons', () => {
  it.each(lessons.map((l) => [l.id, l] as const))('%s fits the highway and its backing', (_id, lesson) => {
    const song = lessonSong(lesson, '')
    const played = song.notes.filter((n) => n.instrument === lesson.instrument)
    const { lanes, placed } = instruments[lesson.instrument].arrange(played)
    expect(placed).toHaveLength(played.length)
    expect(new Set(lanes.map((l) => l.code)).size).toBe(lanes.length)
    const backing = song.notes.filter((n) => n.instrument !== lesson.instrument)
    if (backing.length) expect(Math.abs(endOf(backing) - endOf(played))).toBeLessThanOrEqual(1)
    expect(parseNotation(lesson.teaches, lesson.instrument).length).toBeGreaterThan(0)
  })
})

describe('computer keys', () => {
  const keyOf = (id: string, pitch: number) => {
    const lesson = lessons.find((l) => l.id === id)!
    const { lanes } = instruments.piano.arrange(lessonSong(lesson, '').notes.filter((n) => n.instrument === 'piano'))
    return lanes.find((l) => l.pitch === pitch)?.code
  }
  it('put the five notes of the right hand on the right side of the keyboard', () => {
    expect([60, 62, 64, 65, 67].map((p) => keyOf('p2', p))).toEqual(['KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'])
    expect([61, 63, 66].map((p) => keyOf('p2', p))).toEqual(['KeyU', 'KeyI', 'KeyP'])
  })
  it('slide to the left only as far as a longer song needs', () => {
    expect(['p1', 'p3', 'p9', 'p5'].map((id) => keyOf(id, 60))).toEqual(['KeyH', 'KeyG', 'KeyD', 'KeyA'])
  })
})

describe('MusicXML', () => {
  it('reads tie, chord, chord symbol, rest and second voice', () => {
    const note = (step: string, dur: number, extra = '') => `<note>${extra.includes('chord') ? '<chord/>' : ''}<pitch><step>${step}</step><octave>4</octave></pitch><duration>${dur}</duration>${extra.replace('chord', '')}</note>`
    const song = readMusicXml(`<score-partwise><work><work-title>Test</work-title></work><part><measure>
      <attributes><divisions>2</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes>
      <direction><sound tempo="72"/></direction>
      <harmony><root><root-step>A</root-step></root><kind>minor</kind></harmony>
      ${note('C', 2)}${note('E', 2, 'chord')}<note><rest/><duration>2</duration></note>${note('G', 2, '<tie type="start"/>')}
      <backup><duration>6</duration></backup>${note('A', 6)}</measure>
      <measure>${note('G', 2, '<tie type="stop"/>')}</measure></part></score-partwise>`, 'guitar', '')
    expect(song).toMatchObject({ title: 'Test', bpm: 72, beatsPerBar: 3 })
    expect(song.notes.map((n) => [n.pitch, n.start, n.duration, n.chord])).toEqual([
      [60, 0, 1, undefined], [64, 0, 1, undefined], [67, 2, 2, undefined], [69, 0, 3, undefined], [57, 0, 4, 'Am'],
    ])
  })

  it('refuses quarter tones instead of crashing the screen', () => {
    const song = readMusicXml('<score-partwise><part><measure><note><pitch><step>C</step><alter>0.5</alter><octave>4</octave></pitch><duration>1</duration></note></measure></part></score-partwise>', 'piano', 'x')
    expect(() => addSong(song)).toThrow('quarter tone')
  })
})

describe('language', () => {
  it('keeps the error in English for the agent and translates it for the screen', () => {
    try {
      parseNotation('C4 H4', 'piano')
      expect.unreachable()
    } catch (error) {
      expect((error as Error).message).toMatch(/at beat 1: Invalid note/)
      expect(errorText(error, messages['pt-BR'])).toMatch(/na batida 1: Nota inválida/)
    }
  })
  it('keeps songs and progress saved with the old Portuguese ids', () => {
    const v1 = { songs: [{ notes: [{ instrument: 'violao' }] }], progress: { stars: { p1: 3, v2: 1 } }, notation: 'do', instrument: 'violao' }
    expect(JSON.parse(fromV1(JSON.stringify(v1)))).toEqual({
      songs: [{ notes: [{ instrument: 'guitar' }] }], progress: { stars: { p1: 3, g2: 1 } }, notation: 'solfege', instrument: 'guitar',
    })
  })
})

describe('shared link', () => {
  it('opens the song once, even when the link is opened again', () => {
    const file = { title: 'Shared', bpm: 90, beats_per_bar: 4, parts: [{ instrument: 'piano', notes: 'C4+E4:1 [Am]:2' }] }
    const before = getState().songs.length
    for (let i = 0; i < 2; i++) {
      location.hash = `song=${encodeURIComponent(JSON.stringify(file))}`
      openSharedSong()
    }
    expect(writeSongFile(currentSong())).toEqual(file)
    expect(getState().songs).toHaveLength(before + 1)
    expect(location.hash).toBe('')
  })
})

describe('agent code', () => {
  const code = (server: string) => btoa(JSON.stringify({ server, token: 'abc' }))

  it('only accepts a bridge on this computer', () => {
    expect(readCode(` ${code('ws://localhost:4797')}\n`)).toEqual({ server: 'ws://localhost:4797', token: 'abc' })
    expect(readCode(code('ws://localhost:4797@evil.example'))).toBeUndefined()
    expect(readCode(code('wss://evil.example'))).toBeUndefined()
    expect(readCode('hello')).toBeUndefined()
  })
})

describe('fingers', () => {
  it('gives every piano note a finger the hand can reach', () => {
    for (const lesson of lessons.filter((l) => l.fingers)) {
      const notes = lessonSong(lesson, '').notes.filter((n) => n.instrument === lesson.instrument)
      expect(lesson.fingers!.replaceAll(' ', ''), lesson.id).toHaveLength(notes.length)
      if (lesson.instrument !== 'piano') continue
      for (const a of notes) for (const b of notes) {
        if (a.start === b.start && a.pitch < b.pitch) expect(a.finger!, lesson.id).toBeLessThan(b.finger!)
      }
    }
  })
  it('finds the starting position from the notes', () => {
    const hand = (id: string) => {
      const { keys, moves } = startingHand(lessonSong(lessons.find((l) => l.id === id)!, '').notes)
      return [Object.fromEntries(keys), moves]
    }
    expect(hand('p1')).toEqual([{ 1: 60, 2: 62, 3: 64, 4: 65, 5: 67 }, false])
    expect(hand('p6')).toEqual([{ 1: 62, 2: 64, 3: 66, 4: 67, 5: 69 }, false])
    expect(hand('p3')).toEqual([{ 1: 60, 4: 67, 5: 69 }, true])
  })
  it('puts a finger on every fretted string of the chords, and only there', () => {
    for (const [chord, fingers] of Object.entries(CHORD_FINGERS))
      expect(chordShape(chord).map((fret) => !!fret), chord).toEqual([...fingers].map((f) => f !== '-'))
  })
})

describe('arrow keys', () => {
  const box = (left: number, top: number) => ({ left, top, right: left + 10, bottom: top + 10 })
  const boxes = [box(100, 0), box(50, 60), box(20, 0), box(0, 30)]

  it('goes to the closest control on that side, in line first', () => {
    expect(nearestBox(box(0, 0), boxes, [1, 0])).toBe(2)
    expect(nearestBox(box(0, 0), boxes, [0, 1])).toBe(3)
  })

  it('stays on the row even when the next row has something closer', () => {
    expect(nearestBox(box(0, 0), [box(5, 15), box(90, 0)], [1, 0])).toBe(1)
  })

  it('stays when there is nothing on that side', () => {
    expect(nearestBox(box(0, 0), boxes, [0, -1])).toBe(-1)
  })
})

it('flattens peaks above the limit instead of wrapping them around', () => {
  expect([...toInt16(new Float32Array([0, 1.5, -1.5]))]).toEqual([0, 32767, -32767])
})

it('writes a WAV header that matches the samples', () => {
  const wav = encodeWav({ sampleRate: 44100, getChannelData: () => new Float32Array(10) })
  expect(wav.size).toBe(44 + 10 * 2 * 2)
  expect(wav.type).toBe('audio/wav')
})
