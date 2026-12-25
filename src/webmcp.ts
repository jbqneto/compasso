import { addNotes, addSong, changeSong, moveToInstrument, playSong, removeNotes, stopSong } from './core/commands'
import { endOf, LIMITS, type Song } from './core/music'
import { isInstrument, readParts, readSongFile, writeSongFile } from './core/songFile'
import { currentSong, getMessages, setState } from './core/store'
import { en } from './i18n/en'
import { AppError, type Messages } from './i18n/messages'

/** Chrome's experimental API (document.modelContext). Translates the agent's text into the app's commands. */
interface Tool {
  name: keyof Messages['tools']
  inputSchema: object
  annotations?: { readOnlyHint?: boolean; untrustedContentHint?: boolean }
  execute: (input: Record<string, unknown>) => unknown
}
declare global {
  interface Document { modelContext?: { registerTool(tool: Tool & { description: string }): Promise<void> } }
}

const instrument = { type: 'string', enum: ['piano', 'guitar'] }
const beat = (description: string) => ({ type: 'number', minimum: 0, maximum: LIMITS.beats, description })
const title = { type: 'string', maxLength: 120 }
const bpm = { type: 'number', minimum: LIMITS.minBpm, maximum: LIMITS.maxBpm, description: 'Beats per minute.' }
const beats_per_bar = { type: 'integer', minimum: 1, maximum: 12, description: 'Beats in each bar.' }
const parts = {
  type: 'array',
  minItems: 1,
  description: 'Voices that play at the same time, all counted from beat 0. Use one for the melody and another for the chords.',
  items: {
    type: 'object',
    required: ['instrument', 'notes'],
    properties: {
      instrument,
      notes: {
        type: 'string',
        description:
          'Items separated by spaces, played in sequence. "C4:1.5" is note and duration in beats (no duration = 1; C4 is middle C; use # or b). ' +
          '"C4+E4+G4:2" sounds together. "[Am]:4" or "[C/E]:2" is a chord symbol. "-:1" is a rest. "@16" jumps to beat 16. "|" separates bars and is ignored. ' +
          'Example: "E4 D4 C4:2 | -:1 G4:0.5 A4:0.5 [C]:2".',
      },
    },
  },
}

const describe = (song: Song) =>
  `"${song.title}": ${song.notes.length} notes and chords, ${endOf(song.notes)} beats at ${song.bpm} bpm.`

const show = () => setState({ view: 'create' })

const optionalNumber = (value: unknown, name: string, fallback: number) => {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error(`"${name}" must be a number from 0 up.`)
  return value
}

const optionalInstrument = (value: unknown) => {
  if (value !== undefined && !isInstrument(value)) throw new AppError((m) => m.errors.instrument)
  return value
}

export const tools: Tool[] = [
  {
    name: 'read_song',
    inputSchema: { type: 'object', properties: { from: beat('First beat of the range.'), to: beat('Final beat, not included.') } },
    annotations: { readOnlyHint: true },
    execute: (input) => {
      const song = currentSong()
      const from = optionalNumber(input.from, 'from', 0)
      const to = optionalNumber(input.to, 'to', Infinity)
      return { ...writeSongFile({ ...song, notes: song.notes.filter((n) => n.start >= from && n.start < to) }), beats: endOf(song.notes) }
    },
  },
  {
    name: 'create_song',
    inputSchema: { type: 'object', required: ['title', 'bpm', 'parts'], properties: { title, bpm, beats_per_bar, parts } },
    execute: (input) => {
      const song = addSong(readSongFile(input))
      show()
      return `Created ${describe(song)}`
    },
  },
  {
    name: 'add_parts',
    inputSchema: { type: 'object', required: ['parts'], properties: { parts, start_at: beat('Adds this beat to the start of every part.') } },
    execute: (input) => {
      const shift = optionalNumber(input.start_at, 'start_at', 0)
      const song = addNotes(readParts(input.parts).map((n) => ({ ...n, start: n.start + shift })))
      show()
      return `Updated ${describe(song)}`
    },
  },
  {
    name: 'remove_range',
    inputSchema: {
      type: 'object',
      required: ['from', 'to'],
      properties: { from: beat('First beat.'), to: beat('Final beat, not included.'), instrument: { ...instrument, description: 'Without it, removes from both.' } },
    },
    execute: (input) => {
      if (input.from === undefined || input.to === undefined) throw new Error('Send "from" and "to".')
      const only = optionalInstrument(input.instrument)
      const from = optionalNumber(input.from, 'from', 0)
      const to = optionalNumber(input.to, 'to', 0)
      const removed = removeNotes((n) => n.start >= from && n.start < to && (!only || n.instrument === only))
      show()
      return `${removed} removed. ${describe(currentSong())}`
    },
  },
  {
    name: 'update_song',
    inputSchema: { type: 'object', properties: { title, bpm, beats_per_bar, instrument } },
    execute: (input) => {
      const target = optionalInstrument(input.instrument)
      if (input.title !== undefined && typeof input.title !== 'string') throw new Error('"title" must be a text.')
      const song = currentSong()
      changeSong({ title: input.title ?? song.title, bpm: (input.bpm ?? song.bpm) as number, beatsPerBar: (input.beats_per_bar ?? song.beatsPerBar) as number })
      if (target) moveToInstrument(target)
      show()
      return `Updated ${describe(currentSong())}`
    },
  },
  {
    name: 'play_song',
    inputSchema: { type: 'object', properties: { from: beat('Starting beat.') } },
    execute: async (input) => {
      show()
      const started = await playSong(optionalNumber(input.from, 'from', 0))
      return started
        ? `Playing ${describe(currentSong())}`
        : `The browser only allows sound after a click on the page. Ask the person to press the "${getMessages().create.play}" button.`
    },
  },
  {
    name: 'stop_song',
    inputSchema: { type: 'object', properties: {} },
    execute: () => {
      stopSong()
      return 'Stopped.'
    },
  },
]

/** Chrome 159 hides the message of thrown errors; returned as text, the agent knows what to fix. */
async function explain(tool: Tool, input: Record<string, unknown>) {
  try {
    return await tool.execute(input ?? {})
  } catch (error) {
    return `Error, nothing changed. ${(error as Error).message}`
  }
}

export function callTool(name: string, input: Record<string, unknown>) {
  const tool = tools.find((t) => t.name === name)
  return tool ? explain(tool, input) : `Error, there is no tool called "${name}".`
}

export const agentReady = !!document.modelContext

export async function registerTools() {
  for (const tool of tools) {
    try {
      await document.modelContext?.registerTool({
        ...tool,
        description: en.tools[tool.name],
        // Any answer may quote titles and notes that came from third party files.
        annotations: { ...tool.annotations, untrustedContentHint: true },
        execute: (input) => explain(tool, input),
      })
    } catch (error) {
      console.error(`Failed to register the tool ${tool.name}:`, error)
    }
  }
}
