import '@fontsource-variable/dm-sans'
import '@fontsource/dela-gothic-one/latin.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { recordingsReady } from './core/recordings'
import './style.css'
import { reconnect } from './bridge'
import { openSharedSong } from './sharedSong'
import { registerTools } from './webmcp'

openSharedSong()
void registerTools()
void reconnect()
void recordingsReady()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
