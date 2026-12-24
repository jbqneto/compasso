import type { ComponentType } from 'react'
import type { InstrumentId, Note, Notation } from '../core/music'

/** O que a pessoa tocou: uma nota solta ou um acorde pela cifra. */
export interface Press { pitch: number; chord?: string }

export type Mark = 'alvo' | 'certo' | 'errado'

export interface SurfaceProps {
  notation: Notation
  onPlay: (press: Press) => void
  onRelease: (press: Press) => void
  /** Alturas soando agora na reprodução. */
  sounding?: ReadonlySet<number>
  mark?: { press: Press; kind: Mark }
}

export interface Lane { id: string; code: string; keyLabel: string; pitch: number; chord?: string }

/** Uma nota posicionada na pista. `detail` completa o nome, como a casa do violão. */
export interface LaneNote { lane: string; note: Note; pitches: number[]; detail?: string }

/** Cada instrumento implementa isto; o resto do app não sabe qual está em uso. */
export interface Instrument {
  id: InstrumentId
  name: string
  /** Segundos que o som leva para abafar depois de solto. */
  release: number
  /** Segundos entre uma nota e outra de um acorde. */
  strum: number
  /** Notas gravadas em `public/som/<id>`; as outras saem da mais próxima. */
  recordings: string[]
  /** Som de reserva, para quando as gravações não carregam. */
  synthesize(pitch: number, sampleRate: number): Float32Array<ArrayBuffer>
  /** Alturas que soam ao tocar esta nota ou acorde, da mais grave à mais aguda. */
  voicing(press: Press): number[]
  /** Distribui as notas em pistas tocáveis pelo teclado do computador. */
  arrange(notes: Note[]): { lanes: Lane[]; placed: LaneNote[] }
  Surface: ComponentType<SurfaceProps>
}
