import type { InstrumentId } from '../core/music'
import { guitar } from './guitar'
import type { Instrument } from './instrument'
import { piano } from './piano'

export const instruments: Record<InstrumentId, Instrument> = { piano, violao: guitar }
