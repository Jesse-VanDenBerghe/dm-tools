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

  appDb.setSetting(key, String(value))
  return { key, value: String(value) }
})
