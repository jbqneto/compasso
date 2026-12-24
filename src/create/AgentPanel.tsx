import { useMessages } from '../core/store'
import { agentReady, tools } from '../webmcp'

export function AgentPanel() {
  const all = useMessages()
  const m = all.agent
  return (
    <details className="agent">
      <summary><i data-on={agentReady || undefined} />{m.title} {agentReady ? m.on : m.off}</summary>
      {agentReady ? (
        <>
          <p>{m.intro}</p>
          <ul>{tools.map(({ name }) => <li key={name}><code>{name}</code> {all.tools[name]}</li>)}</ul>
        </>
      ) : (
        <p>{m.enable} <code>chrome://flags/#enable-webmcp-testing</code>{m.enableEnd}</p>
      )}
    </details>
  )
}
