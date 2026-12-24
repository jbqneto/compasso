// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { instruments } from '../instruments'
import { chordShape } from '../instruments/guitar'
import { frequency, guitarTone, pianoTone } from '../instruments/synth'
import { lessons, lessonSong } from '../learn/lessons'
import { addSong } from './commands'
import { endOf, parsePitch } from './music'
import { readMusicXml } from './musicXml'
import { parseNotation, writeNotation } from './notation'
import { RhythmGame, type Target } from './rhythmGame'
import { nearest } from './recordings'
import { readSongFile, writeSongFile } from './songFile'

const target = (time: number, lane = 0): Target => ({ time, lane, duration: 0.5, label: '', color: '', pitches: [60], state: 'pending' })

describe('notação', () => {
  it('lê notas, pausas, acordes e saltos', () => {
    const notes = parseNotation('C4 -:0.5 E4+G4:2 | [Am/G]:4 @0 Bb3:.5', 'piano')
    expect(notes.map((n) => [n.pitch, n.start, n.duration, n.chord])).toEqual([
      [60, 0, 1, undefined], [64, 1.5, 2, undefined], [67, 1.5, 2, undefined], [55, 3.5, 4, 'Am/G'], [58, 0, 0.5, undefined],
    ])
  })
  it('devolve a mesma música depois de escrever e ler', () => {
    const text = 'C4:1 E4+G4:2 [Am]:4 @1 F#3:0.25'
    const plain = (t: string) => parseNotation(t, 'violao').map(({ id: _id, ...n }) => n).sort((a, b) => a.start - b.start || a.pitch - b.pitch)
    expect(plain(writeNotation(parseNotation(text, 'violao')))).toEqual(plain(text))
  })
  it('diz qual item está errado', () => {
    expect(() => parseNotation('C4 D4 H4:1', 'piano')).toThrow(/Item 3 \("H4:1"\), na batida 2/)
    expect(() => parseNotation('C4:abc', 'piano')).toThrow(/Número inválido/)
    expect(() => parseNotation('[Xm]', 'piano')).toThrow(/Acorde inválido/)
  })
  it('recusa argumentos malformados do agente', () => {
    expect(() => readSongFile({ titulo: 'x', bpm: 90, partes: [{ instrumento: 'flauta', notas: 'C4' }] })).toThrow(/instrumento/)
    expect(() => readSongFile({ titulo: 'x', bpm: 90, partes: [] })).toThrow(/partes/)
    expect(writeSongFile(readSongFile({ titulo: 'x', bpm: 90, partes: [{ instrumento: 'piano', notas: 'C4:1' }] })).partes[0].notas).toBe('C4:1')
  })
})

describe('jogo de ritmo', () => {
  it('acerta a nota mais próxima e ignora a já tocada', () => {
    const game = new RhythmGame([target(1), target(1.2)], 0.15)
    expect(game.press(0, 1.18)?.target.time).toBe(1.2)
    expect(game.press(0, 1.05)?.target.time).toBe(1)
    expect(game.press(0, 1.05)).toBeNull()
  })
  it('multiplica a cada dez acertos e zera ao perder', () => {
    const game = new RhythmGame(Array.from({ length: 12 }, (_, i) => target(i)), 0.1)
    for (let i = 0; i < 11; i++) game.press(0, i)
    expect(game.multiplier).toBe(2)
    game.update(20)
    expect(game.combo).toBe(0)
    expect(game.result()).toMatchObject({ hits: 11, total: 12, stars: 3, bestCombo: 11 })
  })
})

describe('instrumentos', () => {
  it('monta os acordes abertos conhecidos', () => {
    const shape = (c: string) => chordShape(c).map((f) => f ?? 'x').join('')
    expect(['C', 'D', 'Dm', 'E', 'Em', 'F', 'G', 'A', 'Am', 'Bm', 'C/E'].map(shape)).toEqual([
      'x32010', 'xx0232', 'xx0231', '022100', '022000', '133211', '320003', 'x02220', 'x02210', 'x24432', '032010',
    ])
  })
  it.each([['piano', pianoTone], ['violão', guitarTone]] as const)('%s soa afinado', (_name, tone) => {
    for (const pitch of [40, 52, 64, 76]) {
      const rate = 48000
      const wave = tone(pitch, rate).slice(rate * 0.2, rate * 0.5)
      const period = rate / frequency(pitch)
      // Várias voltas da onda somam o erro e deixam a medida precisa.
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
      expect(Math.abs(best.cents), `altura ${pitch}`).toBeLessThanOrEqual(8)
    }
  })
})

describe('gravações', () => {
  const files = Object.keys(import.meta.glob('/public/som/*/*.mp3'))
  it.each(Object.values(instruments))('$name: arquivos existem e cobrem o alcance sem esticar demais', ({ id, recordings }) => {
    for (const name of recordings) expect(files).toContain(`/public/som/${id}/${name.replace('#', 's')}.mp3`)
    const roots = recordings.map(parsePitch)
    const [low, high] = id === 'piano' ? [36, 93] : [40, 81]
    for (let pitch = low; pitch <= high; pitch++) expect(Math.abs(nearest(pitch, roots) - pitch)).toBeLessThanOrEqual(3)
  })
})

describe('lições', () => {
  it.each(lessons.map((l) => [l.id, l] as const))('%s cabe na pista e no acompanhamento', (_id, lesson) => {
    const song = lessonSong(lesson)
    const played = song.notes.filter((n) => n.instrument === lesson.instrument)
    const { lanes, placed } = instruments[lesson.instrument].arrange(played)
    expect(placed).toHaveLength(played.length)
    expect(new Set(lanes.map((l) => l.code)).size).toBe(lanes.length)
    const backing = song.notes.filter((n) => n.instrument !== lesson.instrument)
    if (backing.length) expect(Math.abs(endOf(backing) - endOf(played))).toBeLessThanOrEqual(1)
    expect(parseNotation(lesson.teaches, lesson.instrument).length).toBeGreaterThan(0)
  })
})

describe('MusicXML', () => {
  it('lê ligadura, acorde, cifra, pausa e segunda voz', () => {
    const note = (step: string, dur: number, extra = '') => `<note>${extra.includes('chord') ? '<chord/>' : ''}<pitch><step>${step}</step><octave>4</octave></pitch><duration>${dur}</duration>${extra.replace('chord', '')}</note>`
    const song = readMusicXml(`<score-partwise><work><work-title>Teste</work-title></work><part><measure>
      <attributes><divisions>2</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes>
      <direction><sound tempo="72"/></direction>
      <harmony><root><root-step>A</root-step></root><kind>minor</kind></harmony>
      ${note('C', 2)}${note('E', 2, 'chord')}<note><rest/><duration>2</duration></note>${note('G', 2, '<tie type="start"/>')}
      <backup><duration>6</duration></backup>${note('A', 6)}</measure>
      <measure>${note('G', 2, '<tie type="stop"/>')}</measure></part></score-partwise>`, 'violao')
    expect(song).toMatchObject({ title: 'Teste', bpm: 72, beatsPerBar: 3 })
    expect(song.notes.map((n) => [n.pitch, n.start, n.duration, n.chord])).toEqual([
      [60, 0, 1, undefined], [64, 0, 1, undefined], [67, 2, 2, undefined], [69, 0, 3, undefined], [57, 0, 4, 'Am'],
    ])
  })

  it('recusa quarto de tom em vez de travar a tela', () => {
    const song = readMusicXml('<score-partwise><part><measure><note><pitch><step>C</step><alter>0.5</alter><octave>4</octave></pitch><duration>1</duration></note></measure></part></score-partwise>', 'piano')
    expect(() => addSong(song)).toThrow('quarto de tom')
  })
})
