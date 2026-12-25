import { useSyncExternalStore } from 'react'
import { en } from './i18n/en'
import { callTool, tools } from './webmcp'

/**
 * Link to an MCP agent (Claude Code, Cursor) through the WebMCP bridge that runs on the person's computer
 * (`npx @jason.today/webmcp --mcp`). The agent hands out a one-time code; the bridge trades it for a session.
 */
export type BridgeState = 'off' | 'connecting' | 'on'
interface Session { server: string; token: string }

/** Prefix of the tools in the agent. The address would clash with other pages of the same site. */
const CHANNEL = 'compasso'
const SAVED = 'compasso:bridge'
/** The bridge forgets a page that stays away for a minute. */
const RETRIES = 20
const RETRY_MS = 3000

let state: BridgeState = 'off'
let current: WebSocket | undefined
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const setBridge = (next: BridgeState) => {
  state = next
  listeners.forEach((listener) => listener())
}
export const useBridge = () => useSyncExternalStore(subscribe, () => state)

/** Reads the pasted code. Only a bridge on this computer is accepted: whoever runs it commands the page. */
export function readCode(code: string): Session | undefined {
  try {
    const { server, token } = JSON.parse(atob(code.trim()))
    if (/^ws:\/\/(localhost|127\.0\.0\.1):\d+$/.test(server) && typeof token === 'string' && token) return { server, token }
  } catch { /* not a code */ }
}

function register({ server, token }: Session) {
  return new Promise<Session>((resolve, reject) => {
    const socket = new WebSocket(`${server}/register`)
    socket.onopen = () => socket.send(btoa(JSON.stringify({ server, token, host: CHANNEL })))
    socket.onmessage = (e) => {
      const answer = JSON.parse(e.data)
      if (answer.type === 'registerSuccess') resolve({ server, token: answer.token })
      else reject(new Error(answer.message))
    }
    socket.onclose = () => reject(new Error('The bridge closed the connection.'))
  })
}

function open(session: Session) {
  return new Promise<void>((resolve, reject) => {
    const socket = new WebSocket(`${session.server}/${CHANNEL}?token=${session.token}`)
    const send = (message: object) => socket.send(JSON.stringify(message))
    let opened = false
    socket.onopen = () => {
      opened = true
      current = socket
      for (const { name, inputSchema } of tools) send({ type: 'registerTool', name, description: en.tools[name], inputSchema })
      sessionStorage.setItem(SAVED, JSON.stringify(session))
      setBridge('on')
      resolve()
    }
    socket.onmessage = async (e) => {
      const { type, id, tool, arguments: input } = JSON.parse(e.data)
      if (type === 'ping') send({ type: 'pong', id })
      if (type !== 'callTool') return
      const result = await callTool(tool, input)
      send({ type: 'toolResponse', id, result: { content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result) }] } })
    }
    socket.onclose = () => {
      reject(new Error('Could not open the connection.'))
      if (opened && socket === current) void reconnect()
    }
  })
}

/** Resumes the session of this tab, after a reload or when the agent closes and comes back. */
export async function reconnect() {
  const saved = sessionStorage.getItem(SAVED)
  if (!saved) return
  setBridge('connecting')
  for (let i = 0; i < RETRIES; i++) {
    try {
      return await open(JSON.parse(saved))
    } catch {
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
    }
  }
  sessionStorage.removeItem(SAVED)
  setBridge('off')
}

export async function connect(session: Session) {
  const previous = current
  current = undefined
  previous?.close()
  setBridge('connecting')
  try {
    await open(await register(session))
  } catch (error) {
    setBridge('off')
    throw error
  }
}
