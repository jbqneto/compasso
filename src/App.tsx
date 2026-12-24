import { stopSong } from './core/commands'
import { setState, useStore } from './core/store'
import type { InstrumentId } from './core/music'
import { Create } from './create/Create'
import { instruments } from './instruments'
import { Learn } from './learn/Learn'

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([id, name]) => <button key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{name}</button>)}
    </div>
  )
}

function go(view: 'aprender' | 'criar') {
  stopSong()
  setState({ view })
}

export function App() {
  const { view, instrument, notation, progress } = useStore((s) => s)
  return (
    <>
      <header className="site">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); go('aprender') }}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 5v22M27 5v22" /><ellipse cx="16" cy="17" rx="6" ry="4.4" transform="rotate(-22 16 17)" /></svg>
          Compasso
        </a>
        <Choice label="Modo" value={view} options={[['aprender', 'Aprender'], ['criar', 'Criar']]} onChange={go} />
        <Choice<InstrumentId> label="Instrumento" value={instrument} options={[['piano', instruments.piano.name], ['violao', instruments.violao.name]]} onChange={(instrument) => setState({ instrument })} />
        <Choice label="Nome das notas" value={notation} options={[['do', 'Dó Ré Mi'], ['c', 'C D E']]} onChange={(notation) => setState({ notation })} />
        <p className="stats"><strong>{progress.streak}</strong> {progress.streak === 1 ? 'dia' : 'dias'} <strong>{progress.xp}</strong> xp</p>
      </header>
      <main key={`${view}-${instrument}`}>{view === 'aprender' ? <Learn /> : <Create />}</main>
      <footer className="credits">
        Gravações: piano <a href="https://sfzinstruments.github.io/pianos/salamander">Salamander Grand Piano</a>, de Alexander Holm (<a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>), e
        violão <a href="https://freesound.org/people/quartertone/packs/11573/">ClassicalGuitar-multisampled</a>, de quartertone (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), com cortes e ajuste de volume.
      </footer>
    </>
  )
}
