# Compasso

Learn and create music in the browser, with piano and guitar. The interface is available in English and Brazilian Portuguese.

**Live site:** https://jbqneto.github.io/compasso/

```bash
npm install
npm run dev      # opens at http://localhost:5173
npm test
npm run build
```

Every push to `main` runs the tests and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`).

## How it is organized

- `src/core/commands.ts`: the contract. Every command that changes a song goes through here, with its validation. The screen and the agent only call these commands.
- `src/webmcp.ts`: exposes the commands as WebMCP tools.
- `src/bridge.ts`: link to an MCP agent through the WebMCP bridge.
- `src/instruments/`: `Instrument` is the only abstraction; piano and guitar implement it.
- `src/learn/` and `src/create/`: the two modes.
- `src/i18n/`: interface text. `en.ts` is the source and TypeScript requires `ptBR.ts` to have the same keys. Errors reach the agent in English and the screen in the chosen language.

## Notation

The same one for the agent, the lessons and the `.json` files. Durations are in beats; without one it is 1.

| Text | Meaning |
|---|---|
| `C4:1.5` | middle C for a beat and a half (`F#3`, `Bb4`) |
| `C4+E4+G4:2` | notes together |
| `[Am]:4` | chord symbol |
| `-:1` | rest |
| `@16` | jumps to beat 16 |
| <code>&#124;</code> | bar line, for reading only |

A song file:

```json
{
  "title": "Two bars",
  "bpm": 90,
  "beats_per_bar": 4,
  "parts": [
    { "instrument": "piano", "notes": "E4 D4 C4:2 | G4:4" },
    { "instrument": "guitar", "notes": "[C]:4 [G]:4" }
  ]
}
```

A link can carry a song to another device: `https://jbqneto.github.io/compasso/#song=<file>`, where `<file>` is the JSON above passed through `encodeURIComponent`.

## Composing with an agent (WebMCP)

There are two ways, with the same tools:

- **MCP agent** (Claude Code, Cursor and others): press **Connect agent** and follow the steps. It uses the [WebMCP bridge](https://github.com/jasonjmcghee/WebMCP), added to the agent with `claude mcp add --scope user webmcp -- npx -y @jason.today/webmcp@0.1.13 --mcp`. Ask the agent for a webmcp token, paste it in the page and the tools show up as `compasso-create_song` and so on. The agent, the bridge and the browser run on the same computer.
- **Browser agent**: the page also registers its tools in `document.modelContext`, which in Chrome still needs `chrome://flags/#enable-webmcp-testing`.

Then ask, for example: "read this PDF score and create the song in Compasso". The agent reads the PDF; the site only receives the notes.

The bridge from npm listens on port 4797 on every network interface, protected by a token. If the page is open in two tabs, the commands go to the tab that connected first. After a minute away, the page needs a new code.

## Recordings

- Piano: Salamander Grand Piano, by Alexander Holm, CC BY 3.0, as MP3 from the `Tonejs/audio` repository.
- Guitar: ClassicalGuitar-multisampled, by quartertone (Freesound), CC BY 4.0, as MP3 from the `nbrosowsky/tonejs-instruments` repository. The file called `D5` there sounds as D♯ and is `Ds5` here.

The site trims the leading silence and evens out the volume. The credits in the footer are required by the licenses. If the recordings do not load, a synthesized sound takes over.

## Downloading

The download button of the editor offers the audio (`.mp3` or `.wav`) and the project (`.json`). The audio goes through the same path as playback, in an `OfflineAudioContext`, and is encoded in the browser, the MP3 by [lamejs](https://github.com/shijinyu/lamejs) (LGPL-3.0), which is only loaded at that moment.

## Keyboard only

Everything works without a mouse, with the same keys on every screen, written on the buttons (`src/ui/keyboard.ts`, `src/instruments/useKeys.ts`):

- Arrows walk between the controls, `Enter` presses the focused one or, with no focus, the main button; `Esc` goes back or pauses.
- `Space` always makes sound: it plays the question, starts the highway and plays or stops the song in the editor.
- A question is answered with the key that plays the note in that lesson, or with `1`, `2`, `3` when some option has no key of its own.
- In the note editor, the arrows move a cursor and `Enter` creates or removes a note.

## Piano

The keyboard has the 88 keys of a real one, in its proportions. Pressing near the edge of a key plays louder; `V` or the pedal button sustains; `Z` and `X` move the computer keys by an octave.

## Fingers

Every lesson starts by showing where the fingers go, on the computer keyboard, on a touch screen or on a real instrument. Piano fingerings are written with each lesson in `src/learn/lessons.ts`; on the guitar they come from the fret and from the chord table in `src/learn/fingers.ts`. Songs made in the editor have no fingering.

The computer keys slide so that the right hand rests on the right side of the keyboard: five notes from C fall on `H J K L Ç`, and longer songs start further to the left. The hand is one picture, `public/art/hand.webp`; `src/ui/Hand.tsx` only places and scales it, and repeats the number of each finger on the finger and on its key.

## Art

`public/art` holds the piano and guitar, generated with Google Flow and cut out so that the shadow stays translucent over any color. The hand was generated with Gemini. The colors of each instrument are the tokens at the top of `src/style.css`.

## Known limits

- The recordings (19 for the piano, 15 for the guitar) have a single intensity; the other notes come from the nearest one. A softer touch lowers the volume and darkens the tone, but songs do not store intensity or pedal.
- MusicXML: repeats play once and compressed `.mxl` files do not open.
- There is no MIDI or microphone input.
