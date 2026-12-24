import { agentReady, tools } from '../webmcp'

export function AgentPanel() {
  return (
    <details className="agent">
      <summary><i data-on={agentReady || undefined} />Compor com um agente: {agentReady ? 'ferramentas prontas nesta página' : 'WebMCP desligado neste navegador'}</summary>
      {agentReady ? (
        <>
          <p>Um agente com suporte a WebMCP conectado a esta aba já consegue usar:</p>
          <ul>{tools.map((tool) => <li key={tool.name}><code>{tool.name}</code> {tool.description}</li>)}</ul>
        </>
      ) : (
        <p>O WebMCP ainda é experimental e está no Chrome a partir da versão 149. Abra <code>chrome://flags/#enable-webmcp-testing</code>, ative, reinicie o navegador e volte aqui. O resto do site funciona sem ele.</p>
      )}
    </details>
  )
}
