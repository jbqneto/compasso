import '@fontsource-variable/dm-sans'
import '@fontsource-variable/space-grotesk'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { recordingsReady } from './core/recordings'
import './style.css'
import { registerTools } from './webmcp'

void registerTools()
void recordingsReady()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
