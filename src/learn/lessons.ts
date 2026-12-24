import { createSong, type InstrumentId, type Song } from '../core/music'
import { parseNotation } from '../core/notation'
import type { LevelId } from './levels'

export interface Lesson {
  id: string
  instrument: InstrumentId
  level: LevelId
  title: string
  tip: string
  /** Notas ou acordes que a lição apresenta, na mesma notação das músicas. */
  teaches: string
  song: { title: string; bpm: number; beatsPerBar?: number; notes: string; backing?: string }
}

const twice = (text: string) => `${text} ${text}`

/** Só melodias em domínio público, tradicionais ou exercícios próprios. */
export const lessons: Lesson[] = [
  {
    id: 'p1', instrument: 'piano', level: 'iniciante', title: 'Dó, Ré, Mi',
    tip: 'O Dó fica logo à esquerda do par de teclas pretas. Ré e Mi vêm na sequência.',
    teaches: 'C4 D4 E4',
    song: { title: 'Maria tinha um cordeirinho', bpm: 100, notes: 'E4 D4 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 E4 E4:2 E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4:4', backing: '[C]:8 [G]:4 [C]:4 [C]:8 [G]:4 [C]:4' },
  },
  {
    id: 'p2', instrument: 'piano', level: 'iniciante', title: 'Fá e Sol',
    tip: 'O Fá fica à esquerda do trio de teclas pretas. Com cinco notas já dá para tocar Beethoven.',
    teaches: 'F4 G4',
    song: { title: 'Hino à Alegria', bpm: 110, notes: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:0.5 C4:2', backing: '[C]:4 [G]:4 [C]:4 [G]:4 [C]:4 [G]:4 [C]:4 [G]:2 [C]:2' },
  },
  {
    id: 'p3', instrument: 'piano', level: 'iniciante', title: 'Chegou o Lá',
    tip: 'Aqui aparece o primeiro salto: do Dó direto para o Sol.',
    teaches: 'A4 G4',
    song: { title: 'Brilha, brilha, estrelinha', bpm: 105, notes: 'C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2 G4 G4 F4 F4 E4 E4 D4:2 G4 G4 F4 F4 E4 E4 D4:2 C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2', backing: '[C]:4 [F]:2 [C]:2 [F]:2 [C]:2 [G]:2 [C]:2 [C]:2 [F]:2 [C]:2 [G]:2 [C]:2 [F]:2 [C]:2 [G]:2 [C]:4 [F]:2 [C]:2 [F]:2 [C]:2 [G]:2 [C]:2' },
  },
  {
    id: 'p4', instrument: 'piano', level: 'intermediario', title: 'Colcheias',
    tip: 'Duas colcheias cabem em um tempo. Conte "um-e, dois-e".',
    teaches: 'G4 A4 F4',
    song: { title: 'Frei João', bpm: 110, notes: `${twice('C4 D4 E4 C4')} ${twice('E4 F4 G4:2')} ${twice('G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4')} ${twice('C4 G4 C4:2')}`, backing: twice(twice('[C]:4 [C]:4')) },
  },
  {
    id: 'p5', instrument: 'piano', level: 'intermediario', title: 'Três notas juntas',
    tip: 'Um acorde maior pula uma tecla branca entre cada dedo. Aperte as três ao mesmo tempo.',
    teaches: 'C4+E4+G4 F4+A4+C5 G4+B4+D5',
    song: { title: 'Dó, Fá, Sol e Lá menor', bpm: 90, notes: twice('C4+E4+G4:2 F4+A4+C5:2 G4+B4+D5:2 C4+E4+G4:2 A4+C5+E5:2 F4+A4+C5:2 G4+B4+D5:2 C4+E4+G4:2') },
  },
  {
    id: 'p6', instrument: 'piano', level: 'intermediario', title: 'A primeira tecla preta',
    tip: 'Em Ré maior, o Fá sobe para a tecla preta à direita dele: Fá sustenido.',
    teaches: 'F#4 D4 A4',
    song: { title: 'Hino à Alegria em Ré', bpm: 120, notes: 'F#4 F#4 G4 A4 A4 G4 F#4 E4 D4 D4 E4 F#4 F#4:1.5 E4:0.5 E4:2 F#4 F#4 G4 A4 A4 G4 F#4 E4 D4 D4 E4 F#4 E4:1.5 D4:0.5 D4:2', backing: '[D]:4 [A]:4 [D]:4 [A]:4 [D]:4 [A]:4 [D]:4 [A]:2 [D]:2' },
  },
  {
    id: 'p7', instrument: 'piano', level: 'avancado', title: 'Mi e Ré sustenido',
    tip: 'Comece leve e regular. O balanço entre Mi e Ré sustenido é a assinatura da peça.',
    teaches: 'E5 D#5 G#4',
    song: { title: 'Für Elise, início', bpm: 60, beatsPerBar: 3, notes: 'E5:.25 D#5:.25 E5:.25 D#5:.25 E5:.25 B4:.25 D5:.25 C5:.25 A4:.5 -:.25 C4:.25 E4:.25 A4:.25 B4:.5 -:.25 E4:.25 G#4:.25 B4:.25 C5:.5 -:.25 E4:.25 E5:.25 D#5:.25 E5:.25 D#5:.25 E5:.25 B4:.25 D5:.25 C5:.25 A4:.5 -:.25 C4:.25 E4:.25 A4:.25 B4:.5 -:.25 E4:.25 C5:.25 B4:.25 A4:1' },
  },
  {
    id: 'p8', instrument: 'piano', level: 'avancado', title: 'Terças',
    tip: 'Duas vozes andando juntas, sempre com uma tecla branca no meio.',
    teaches: 'C5+E5 B4+D5 A4+C5',
    song: { title: 'Cânone, sobre Pachelbel', bpm: 100, notes: 'C5+E5:2 B4+D5:2 A4+C5:2 G4+B4:2 F4+A4:2 E4+G4:2 F4+A4:2 G4+B4:2 E5 C5 D5 B4 C5 A4 B4 G4 A4 F4 G4 E4 A4 F4 B4 G4 C5+E5:4', backing: `${twice('[C]:2 [G]:2 [Am]:2 [Em]:2 [F]:2 [C]:2 [F]:2 [G]:2')} [C]:4` },
  },
  {
    id: 'p9', instrument: 'piano', level: 'avancado', title: 'Escala cromática',
    tip: 'Todas as teclas, brancas e pretas, sem pular nenhuma. Regularidade antes de velocidade.',
    teaches: 'C#4 D#4 G#4',
    song: { title: 'Subida e descida cromática', bpm: 110, notes: 'C4:.5 C#4:.5 D4:.5 D#4:.5 E4:.5 F4:.5 F#4:.5 G4:.5 G#4:.5 A4:.5 A#4:.5 B4:.5 C5:2 C5:.5 B4:.5 A#4:.5 A4:.5 G#4:.5 G4:.5 F#4:.5 F4:.5 E4:.5 D#4:.5 D4:.5 C#4:.5 C4:2' },
  },
  {
    id: 'v1', instrument: 'violao', level: 'iniciante', title: 'As seis cordas',
    tip: 'Da mais grossa para a mais fina: Mi, Lá, Ré, Sol, Si, Mi.',
    teaches: 'E2 A2 D3 G3 B3 E4',
    song: { title: 'Dedilhado de cordas soltas', bpm: 90, notes: `${twice('E2 G3 B3 E4')} ${twice('A2 G3 B3 E4')} ${twice('D3 G3 B3 E4')} E2 G3 B3 E4 E2:4` },
  },
  {
    id: 'v2', instrument: 'violao', level: 'iniciante', title: 'Melodia em duas cordas',
    tip: 'O número da casa diz onde a mão esquerda aperta. Aqui a pista já aperta por você: cuide da corda e do tempo.',
    teaches: 'E4 F4 G4 D4 C4',
    song: { title: 'Hino à Alegria', bpm: 105, notes: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:0.5 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:0.5 C4:2' },
  },
  {
    id: 'v3', instrument: 'violao', level: 'iniciante', title: 'Mi menor e Lá menor',
    tip: 'Mi menor usa só dois dedos e todas as cordas soam. É o melhor primeiro acorde.',
    teaches: '[Em] [Am]',
    song: { title: 'Dois acordes', bpm: 90, notes: twice('[Em]:2 [Em]:2 [Am]:2 [Am]:2 [Em]:2 [Am]:2 [Em]:4') },
  },
  {
    id: 'v4', instrument: 'violao', level: 'intermediario', title: 'Quatro acordes',
    tip: 'Sol, Ré, Mi menor e Dó acompanham uma quantidade enorme de músicas.',
    teaches: '[G] [D] [Em] [C]',
    song: { title: 'Roda de quatro acordes', bpm: 100, notes: twice('[G]:1 [G]:1 [G]:2 [D]:1 [D]:1 [D]:2 [Em]:1 [Em]:1 [Em]:2 [C]:1 [C]:1 [C]:2') },
  },
  {
    id: 'v5', instrument: 'violao', level: 'intermediario', title: 'Dedilhado',
    tip: 'O polegar cuida dos baixos. Os outros dedos sobem e descem pelas cordas agudas.',
    teaches: 'A2 E3 A3 C4 E4',
    song: { title: 'Lá menor, Dó, Sol e Mi menor', bpm: 80, notes: 'A2:.5 E3:.5 A3:.5 C4:.5 E4:.5 C4:.5 A3:.5 E3:.5 C3:.5 E3:.5 G3:.5 C4:.5 E4:.5 C4:.5 G3:.5 E3:.5 G2:.5 D3:.5 G3:.5 B3:.5 E4:.5 B3:.5 G3:.5 D3:.5 E2:.5 E3:.5 G3:.5 B3:.5 E4:.5 B3:.5 G3:.5 E3:.5 A2:4' },
  },
  {
    id: 'v6', instrument: 'violao', level: 'intermediario', title: 'Escala de Dó',
    tip: 'A escala atravessa quatro cordas. Repare onde ela muda de corda.',
    teaches: 'C3 F3 G3 B3',
    song: { title: 'Escala de Dó maior', bpm: 100, notes: 'C3 D3 E3 F3 G3 A3 B3 C4 C4 B3 A3 G3 F3 E3 D3 C3 C3:.5 D3:.5 E3:.5 F3:.5 G3:.5 A3:.5 B3:.5 C4:.5 B3:.5 A3:.5 G3:.5 F3:.5 E3:.5 D3:.5 C3:2', backing: '[C]:4 [G]:4 [G]:4 [C]:4 [C]:4 [G]:3 [C]:2' },
  },
  {
    id: 'v7', instrument: 'violao', level: 'avancado', title: 'Pestanas',
    tip: 'Em Fá e Si menor o indicador deita sobre várias cordas. No violão de verdade, isso leva semanas de treino.',
    teaches: '[F] [Bm]',
    song: { title: 'Trocas com pestana', bpm: 105, notes: twice('[C]:1 [C]:1 [F]:2 [G]:1 [G]:1 [Bm]:2 [Em]:1 [Bm]:1 [C]:1 [F]:1 [G]:4') },
  },
  {
    id: 'v8', instrument: 'violao', level: 'avancado', title: 'Melodia em três tempos',
    tip: 'Sinta o primeiro tempo de cada compasso. A melodia começa antes dele.',
    teaches: 'A3 C4 G#3',
    song: { title: 'Greensleeves', bpm: 130, beatsPerBar: 3, notes: '@2 A3 C4:2 D4 E4:1.5 F4:.5 E4 D4:2 B3 G3:1.5 A3:.5 B3 C4:2 A3 A3:1.5 G#3:.5 A3 B3:2 G#3 E3:2', backing: '@3 [Am]:6 [G]:6 [Am]:6 [E]:5' },
  },
  {
    id: 'v9', instrument: 'violao', level: 'avancado', title: 'Batida sincopada',
    tip: 'Os acordes caem fora do tempo forte. Deixe o metrônomo guiar e não corra.',
    teaches: '[Am] [F] [C] [G]',
    song: { title: 'Quatro acordes no contratempo', bpm: 100, notes: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'].map((c) => `[${c}]:1 [${c}]:.5 [${c}]:1 [${c}]:.5 [${c}]:1`).join(' ') },
  },
]

export function lessonSong(lesson: Lesson): Song {
  const { title, bpm, beatsPerBar, notes, backing } = lesson.song
  const other = lesson.instrument === 'piano' ? 'violao' : 'piano'
  return createSong(title, [...parseNotation(notes, lesson.instrument), ...(backing ? parseNotation(backing, other) : [])], bpm, beatsPerBar)
}
