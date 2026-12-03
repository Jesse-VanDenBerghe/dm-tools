import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('~/server/utils/appDbInstance', () => ({
  appDb: {
    getSetting: vi.fn(),
  },
}))

import { getConfiguredAiModel, getConfiguredAiProvider, type SettingsReader } from '~/server/utils/aiSettings'

function makeSettings(values: Record<string, string | undefined>): SettingsReader {
  return {
    getSetting: key => values[key],
  }
}

describe('aiSettings', () => {
  const origProvider = process.env.QUILL_PROVIDER
  const origModel = process.env.QUILL_MODEL
  const origAgyModel = process.env.QUILL_AGY_MODEL

  beforeEach(() => {
    delete process.env.QUILL_PROVIDER
    delete process.env.QUILL_MODEL
    delete process.env.QUILL_AGY_MODEL
  })

  afterEach(() => {
    if (origProvider === undefined) delete process.env.QUILL_PROVIDER
    else process.env.QUILL_PROVIDER = origProvider
    if (origModel === undefined) delete process.env.QUILL_MODEL
    else process.env.QUILL_MODEL = origModel
    if (origAgyModel === undefined) delete process.env.QUILL_AGY_MODEL
    else process.env.QUILL_AGY_MODEL = origAgyModel
  })

  it('defaults to claude and falls back to QUILL_PROVIDER env var (including legacy gemini)', () => {
    expect(getConfiguredAiProvider(makeSettings({}))).toBe('claude')
    process.env.QUILL_PROVIDER = 'agy'
    expect(getConfiguredAiProvider(makeSettings({}))).toBe('agy')
    process.env.QUILL_PROVIDER = 'gemini'
    expect(getConfiguredAiProvider(makeSettings({}))).toBe('agy')
  })

  it('prefers saved ai_provider setting over QUILL_PROVIDER env var', () => {
    process.env.QUILL_PROVIDER = 'agy'
    expect(getConfiguredAiProvider(makeSettings({ ai_provider: 'claude' }))).toBe('claude')
    process.env.QUILL_PROVIDER = 'claude'
    expect(getConfiguredAiProvider(makeSettings({ ai_provider: 'agy' }))).toBe('agy')
    expect(getConfiguredAiProvider(makeSettings({ ai_provider: 'gemini' }))).toBe('agy')
  })

  it('resolves model with saved setting > env var > provider default', () => {
    expect(getConfiguredAiModel('claude', makeSettings({}))).toBe('sonnet')
    expect(getConfiguredAiModel('agy', makeSettings({}))).toBeUndefined()

    process.env.QUILL_MODEL = 'opus'
    process.env.QUILL_AGY_MODEL = 'gemini-4-carbon-low'
    expect(getConfiguredAiModel('claude', makeSettings({}))).toBe('opus')
    expect(getConfiguredAiModel('agy', makeSettings({}))).toBe('gemini-4-carbon-low')

    expect(getConfiguredAiModel('agy', makeSettings({ ai_model: 'gemini-4-neon-high' }))).toBe('gemini-4-neon-high')
    expect(getConfiguredAiModel('claude', makeSettings({ ai_model: '  haiku  ' }))).toBe('haiku')
  })
})
