import { existsSync } from 'fs'
import { appDb } from '~/server/utils/appDbInstance'

export default defineEventHandler(async (event) => {
  const { key, value } = await readBody(event)

  if (!key || typeof key !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'key is required' })
  }

  if (key === 'vault_path' && !existsSync(value)) {
    throw createError({ statusCode: 400, statusMessage: 'Directory does not exist' })
  }

  if (key === 'ai_provider') {
    if (value !== 'claude' && value !== 'agy') {
      throw createError({ statusCode: 400, statusMessage: 'ai_provider must be "claude" or "agy"' })
    }
    appDb.setSetting(key, value)
    return { key, value }
  }

  if (key === 'ai_model') {
    const trimmed = String(value ?? '').trim()
    if (!trimmed) {
      appDb.deleteSetting(key)
      return { key, value: '' }
    }
    appDb.setSetting(key, trimmed)
    return { key, value: trimmed }
  }

  appDb.setSetting(key, String(value))
  return { key, value: String(value) }
})
