# Compasso

Aprender e criar música no navegador, com piano e violão. 

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test
npm run build
```

## Como está organizado

- `src/core/commands.ts`: o contrato. Todo comando que muda uma música passa por aqui, com a validação. A tela e o agente só chamam estes comandos.
- `src/webmcp.ts`: apresenta os comandos como ferramentas WebMCP.
- `src/instruments/`: `Instrument` é a única abstração; piano e violão a implementam.
- `src/learn/` e `src/create/`: os dois modos.

## Notação

A mesma para o agente, para as lições e para os arquivos `.json`. Duração em batidas; sem duração vale 1.

| Texto | Significado |
|---|---|
| `C4:1.5` | Dó central por uma batida e meia (`F#3`, `Bb4`) |
| `C4+E4+G4:2` | notas juntas |
| `[Am]:4` | acorde por cifra |
| `-:1` | pausa |
| `@16` | pula para a batida 16 |
| <code>&#124;</code> | barra de compasso, só para leitura |

## Compor com um agente (WebMCP)

O WebMCP ainda é experimental. É preciso um Chrome recente com `chrome://flags/#enable-webmcp-testing` ligado. O painel "Compor com um agente", no modo Criar, mostra se a página conseguiu registrar as ferramentas.

Para o Claude Code usar a página, configure o `chrome-devtools-mcp` com `--categoryExperimentalWebmcp=true`, abra o Compasso no Chrome que ele controla e peça, por exemplo: "leia esta partitura em PDF e crie a música no Compasso, no violão". O agente lê o PDF; o site recebe só as notas.

## Exemplo

`exemplos/salve-regina.json` abre pelo botão de importar do modo Criar. O arquivo fica só neste computador, fora do git. O arranjo é © 2020 Fundación Canto Católico (arr. JP Rojas): uso pessoal, não publique sem autorização.

## Gravações

- Piano: Salamander Grand Piano, de Alexander Holm, CC BY 3.0, em MP3 do repositório `Tonejs/audio`.
- Violão: ClassicalGuitar-multisampled, de quartertone (Freesound), CC BY 4.0, em MP3 do repositório `nbrosowsky/tonejs-instruments`. O arquivo que lá se chama `D5` soa Ré♯ e aqui é `Ds5`.

O site corta o silêncio inicial e iguala o volume. Os créditos no rodapé são exigência da licença. Se as gravações não carregarem, o som sintetizado assume.

## Limites conhecidos

- São 15 gravações por instrumento, em uma só intensidade; as outras notas saem da gravação mais próxima.
- MusicXML: repetições tocam uma vez e `.mxl` compactado não abre.
- Não há entrada MIDI nem microfone.
