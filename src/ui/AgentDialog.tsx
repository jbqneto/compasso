import { useRef, useState, type FormEvent } from 'react'
import { connect, readCode, useBridge } from '../bridge'
import { useMessages } from '../core/store'
import { agentReady, tools } from '../webmcp'

const COMMAND = 'claude mcp add --scope user webmcp -- npx -y @jason.today/webmcp@0.1.13 --mcp'

function Copy({ text }: { text: string }) {
  const m = useMessages().agent
  const [copied, setCopied] = useState(false)
  return (
    <div className="copy">
      <code>{text}</code>
      <button type="button" className="secondary" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}>{copied ? m.copied : m.copy}</button>
    </div>
  )
}

/** Header button and the steps to connect an agent to this page. */
export function AgentDialog() {
  const all = useMessages()
  const m = all.agent
  const bridge = useBridge()
  const dialog = useRef<HTMLDialogElement>(null)
  const [message, setMessage] = useState('')

  async function pair(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const session = readCode(String(new FormData(form).get('code')))
    if (!session) return setMessage(m.badCode)
    setMessage(m.allow)
    try {
      await connect(session)
      form.reset()
      setMessage('')
    } catch {
      setMessage(m.failed)
    }
  }

  return (
    <>
      <button className="secondary agent-button" data-state={bridge} onClick={() => dialog.current?.showModal()}><i />{m.state[bridge]}</button>
      <dialog ref={dialog} className="agent" aria-labelledby="agent-title">
        <form method="dialog"><h2 id="agent-title">{m.title}</h2><button className="secondary">{m.close}</button></form>
        <p role="status">{bridge === 'on' ? m.ready : m.intro}</p>
        <ol>
          <li><h3>{m.add}</h3><p>{m.addHelp}</p><Copy text={COMMAND} /><p>{m.addEnd}</p></li>
          <li>
            <h3>{m.pair}</h3><p>{m.askCode}</p><Copy text={m.codeRequest} />
            <form onSubmit={pair}>
              <label htmlFor="agent-code">{m.paste}</label>
              <div className="copy"><input id="agent-code" name="code" autoComplete="off" spellCheck={false} required /><button className="primary" disabled={bridge === 'connecting'}>{m.connect}</button></div>
              <p role="alert">{message}</p>
            </form>
          </li>
          <li><h3>{m.ask}</h3><Copy text={m.example} /></li>
        </ol>
        <details><summary>{m.tools}</summary><ul>{tools.map(({ name }) => <li key={name}><code>{name}</code> {all.tools[name]}</li>)}</ul></details>
        {agentReady && <p>{m.browser}</p>}
      </dialog>
    </>
  )
}
