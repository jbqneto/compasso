import { useEffect, useLayoutEffect } from 'react'
import { stopSong } from './core/commands'
import { setState, useMessages, useStore } from './core/store'
import { LETTER_NAMES, type InstrumentId } from './core/music'
import { Create } from './create/Create'
import type { Locale } from './i18n/messages'
import { Learn } from './learn/Learn'
import { AgentDialog } from './ui/AgentDialog'
import { useKeyboard } from './ui/keyboard'
import { switchTo } from './ui/switchTo'

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([id, name]) => <button key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{name}</button>)}
    </div>
  )
}

function go(view: 'learn' | 'create') {
  stopSong()
  setState({ view })
}

export function App() {
  const { view, instrument, notation, locale, progress } = useStore((s) => s)
  const all = useMessages()
  const m = all.app
  const firstThree = (names: readonly string[]) => [names[0], names[2], names[4]].join(' ')
  useKeyboard()
  useEffect(() => { document.documentElement.lang = locale }, [locale])
  // Each instrument has its own colors, all of them in the style sheet.
  useLayoutEffect(() => {
    document.documentElement.dataset.instrument = instrument
    document.querySelector('meta[name=theme-color]')!.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg'))
  }, [instrument])
  return (
    <>
      <header className="site">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); go('learn') }}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 5v22M27 5v22" /><ellipse cx="16" cy="17" rx="6" ry="4.4" transform="rotate(-22 16 17)" /></svg>
          Compasso
        </a>
        <Choice label={m.mode} value={view} options={[['learn', m.learn], ['create', m.create]]} onChange={go} />
        <Choice<InstrumentId> label={m.instrument} value={instrument} options={[['piano', all.instruments.piano], ['guitar', all.instruments.guitar]]} onChange={switchTo} />
        <Choice label={m.noteNames} value={notation} options={[['solfege', firstThree(all.solfege)], ['letters', firstThree(LETTER_NAMES)]]} onChange={(notation) => setState({ notation })} />
        <Choice<Locale> label={m.language} value={locale} options={[['en', 'EN'], ['pt-BR', 'PT']]} onChange={(locale) => setState({ locale })} />
        <AgentDialog />
        <p className="stats"><strong>{progress.streak}</strong> {m.days(progress.streak)} <strong>{progress.xp}</strong> xp</p>
      </header>
      <main key={`${view}-${instrument}`}>{view === 'learn' ? <Learn /> : <Create />}</main>
      <footer className="credits">
        {m.credits.piano} <a href="https://sfzinstruments.github.io/pianos/salamander">Salamander Grand Piano</a>, {m.credits.by} Alexander Holm (<a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>){' '}
        {m.credits.guitar} <a href="https://freesound.org/people/quartertone/packs/11573/">ClassicalGuitar-multisampled</a>, {m.credits.by} quartertone (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), {m.credits.edited}
      </footer>
    </>
  )
}
