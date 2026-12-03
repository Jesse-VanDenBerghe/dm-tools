import { appDb } from './appDbInstance'
import type { AiProvider } from './cliManager'

export type { AiProvider }

export interface SettingsReader {
  getSetting(key: string): string | undefined
}

/** Resolve the configured AI CLI provider, defaulting to Claude. */
export function getConfiguredAiProvider(settings: SettingsReader = appDb): AiProvider {
  const saved = settings.getSetting('ai_provider')
  if (saved === 'agy' || saved === 'gemini') return 'agy'
  if (saved === 'claude') return 'claude'
  const env = process.env.QUILL_PROVIDER
  return env === 'agy' || env === 'gemini' ? 'agy' : 'claude'
}

/** Resolve the optional model override for the active AI CLI provider. */
export function getConfiguredAiModel(provider: AiProvider, settings: SettingsReader = appDb): string | undefined {
  const saved = settings.getSetting('ai_model')?.trim()
  if (saved) return saved
  if (provider === 'claude') return process.env.QUILL_MODEL || 'sonnet'
  return process.env.QUILL_AGY_MODEL?.trim() || undefined
}
