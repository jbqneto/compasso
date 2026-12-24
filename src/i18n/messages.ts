import { en } from './en'
import { ptBR } from './ptBR'

export type Messages = typeof en
export type Locale = 'en' | 'pt-BR'

export const messages: Record<Locale, Messages> = { en, 'pt-BR': ptBR }

export const browserLocale = (): Locale => (navigator.language.startsWith('pt') ? 'pt-BR' : 'en')

/** An error the person can fix. `message` stays in English for the agent; the screen shows `text` in its language. */
export class AppError extends Error {
  constructor(readonly text: (m: Messages) => string) {
    super(text(en))
  }
}

export const errorText = (error: unknown, m: Messages) => (error instanceof AppError ? error.text(m) : (error as Error).message)
