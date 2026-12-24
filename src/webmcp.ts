import { addNotes, addSong, changeSong, moveToInstrument, playSong, removeNotes, stopSong } from './core/commands'
import { endOf, LIMITS, type Song } from './core/music'
import { readParts, readSongFile, writeSongFile } from './core/songFile'
import { currentSong, setState } from './core/store'

/** API experimental do Chrome (document.modelContext). Traduz texto do agente para os comandos do app. */
interface Tool {
  name: string
  description: string
  inputSchema: object
  annotations?: { readOnlyHint?: boolean; untrustedContentHint?: boolean }
  execute: (input: Record<string, unknown>) => unknown
}
declare global {
  interface Document { modelContext?: { registerTool(tool: Tool): Promise<void> } }
}

const instrumento = { type: 'string', enum: ['piano', 'violao'] }
const batida = (description: string) => ({ type: 'number', minimum: 0, maximum: LIMITS.beats, description })
const bpm = { type: 'number', minimum: LIMITS.minBpm, maximum: LIMITS.maxBpm, description: 'Batidas por minuto.' }
const tempos = { type: 'integer', minimum: 1, maximum: 12, description: 'Tempos em cada compasso; 1 tempo = 1 batida.' }
const partes = {
  type: 'array',
  minItems: 1,
  description: 'Vozes que tocam ao mesmo tempo, todas contadas a partir da batida 0. Use uma para a melodia e outra para os acordes.',
  items: {
    type: 'object',
    required: ['instrumento', 'notas'],
    properties: {
      instrumento,
      notas: {
        type: 'string',
        description:
          'Itens separados por espaço, tocados em sequência. "C4:1.5" é nota e duração em batidas (sem duração = 1; C4 é o Dó central; use # ou b). ' +
          '"C4+E4+G4:2" soa junto. "[Am]:4" ou "[C/E]:2" é acorde por cifra. "-:1" é pausa. "@16" pula para a batida 16. "|" separa compassos e é ignorado. ' +
          'Exemplo: "E4 D4 C4:2 | -:1 G4:0.5 A4:0.5 [C]:2".',
      },
    },
  },
}

const describe = (song: Song) =>
  `"${song.title}": ${song.notes.length} notas e acordes, ${endOf(song.notes)} batidas a ${song.bpm} bpm.`

const show = () => setState({ view: 'criar' })

const optionalNumber = (value: unknown, name: string, fallback: number) => {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error(`"${name}" precisa ser um número a partir de 0.`)
  return value
}

export const tools: Tool[] = [
  {
    name: 'ler_musica',
    description: 'Lê a música aberta no editor, na mesma notação usada para escrever. Use para conferir o resultado contra a partitura.',
    inputSchema: { type: 'object', properties: { de: batida('Primeira batida do trecho.'), ate: batida('Batida final, não incluída.') } },
    annotations: { readOnlyHint: true },
    execute: ({ de, ate }) => {
      const song = currentSong()
      const from = optionalNumber(de, 'de', 0)
      const to = optionalNumber(ate, 'ate', Infinity)
      return { ...writeSongFile({ ...song, notes: song.notes.filter((n) => n.start >= from && n.start < to) }), batidas: endOf(song.notes) }
    },
  },
  {
    name: 'criar_musica',
    description: 'Cria uma música nova e a abre no editor. As músicas que já existem não mudam.',
    inputSchema: {
      type: 'object',
      required: ['titulo', 'bpm', 'partes'],
      properties: { titulo: { type: 'string', maxLength: 120 }, bpm, tempos_por_compasso: tempos, partes },
    },
    execute: (input) => {
      const song = addSong(readSongFile(input))
      show()
      return `Criada ${describe(song)}`
    },
  },
  {
    name: 'adicionar_partes',
    description: 'Acrescenta notas à música aberta, por cima do que já existe. Para corrigir uma nota, remova o trecho antes.',
    inputSchema: { type: 'object', required: ['partes'], properties: { partes, a_partir_de: batida('Soma esta batida ao início de todas as partes.') } },
    execute: ({ partes, a_partir_de }) => {
      const shift = optionalNumber(a_partir_de, 'a_partir_de', 0)
      const song = addNotes(readParts(partes).map((n) => ({ ...n, start: n.start + shift })))
      show()
      return `Atualizada ${describe(song)}`
    },
  },
  {
    name: 'remover_trecho',
    description: 'Remove da música aberta as notas que começam entre duas batidas. A pessoa pode desfazer.',
    inputSchema: {
      type: 'object',
      required: ['de', 'ate'],
      properties: { de: batida('Primeira batida.'), ate: batida('Batida final, não incluída.'), instrumento: { ...instrumento, description: 'Sem ele, remove dos dois.' } },
    },
    execute: ({ de, ate, instrumento }) => {
      if (de === undefined || ate === undefined) throw new Error('Informe "de" e "ate".')
      if (instrumento !== undefined && instrumento !== 'piano' && instrumento !== 'violao') throw new Error('"instrumento" precisa ser "piano" ou "violao".')
      const from = optionalNumber(de, 'de', 0)
      const to = optionalNumber(ate, 'ate', 0)
      const removed = removeNotes((n) => n.start >= from && n.start < to && (!instrumento || n.instrument === instrumento))
      show()
      return `${removed} removidas. ${describe(currentSong())}`
    },
  },
  {
    name: 'alterar_musica',
    description: 'Muda título, andamento ou compasso da música aberta, ou passa todas as notas para um só instrumento.',
    inputSchema: { type: 'object', properties: { titulo: { type: 'string', maxLength: 120 }, bpm, tempos_por_compasso: tempos, instrumento } },
    execute: ({ titulo, bpm, tempos_por_compasso, instrumento }) => {
      if (instrumento !== undefined && instrumento !== 'piano' && instrumento !== 'violao') throw new Error('"instrumento" precisa ser "piano" ou "violao".')
      if (titulo !== undefined && typeof titulo !== 'string') throw new Error('"titulo" precisa ser um texto.')
      const song = currentSong()
      changeSong({ title: titulo ?? song.title, bpm: (bpm ?? song.bpm) as number, beatsPerBar: (tempos_por_compasso ?? song.beatsPerBar) as number })
      if (instrumento) moveToInstrument(instrumento)
      show()
      return `Atualizada ${describe(currentSong())}`
    },
  },
  {
    name: 'tocar_musica',
    description: 'Toca a música aberta para a pessoa ouvir.',
    inputSchema: { type: 'object', properties: { de: batida('Batida inicial.') } },
    execute: async ({ de }) => {
      show()
      const started = await playSong(optionalNumber(de, 'de', 0))
      return started
        ? `Tocando ${describe(currentSong())}`
        : 'O navegador só libera o som depois de um clique na página. Peça para a pessoa apertar o botão Tocar.'
    },
  },
  {
    name: 'parar_musica',
    description: 'Para a reprodução.',
    inputSchema: { type: 'object', properties: {} },
    execute: () => {
      stopSong()
      return 'Parado.'
    },
  },
]

/** O Chrome 159 esconde a mensagem de erros lançados; devolvida como texto, o agente sabe o que corrigir. */
async function explain(tool: Tool, input: Record<string, unknown>) {
  try {
    return await tool.execute(input ?? {})
  } catch (error) {
    return `Erro, nada mudou. ${(error as Error).message}`
  }
}

export const agentReady = !!document.modelContext

export async function registerTools() {
  for (const tool of tools) {
    try {
      await document.modelContext?.registerTool({
        ...tool,
        // Toda resposta pode citar títulos e notas vindos de arquivos de terceiros.
        annotations: { ...tool.annotations, untrustedContentHint: true },
        execute: (input) => explain(tool, input),
      })
    } catch (error) {
      console.error(`Falha ao registrar a ferramenta ${tool.name}:`, error)
    }
  }
}
