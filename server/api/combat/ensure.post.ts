import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const body = await readBody(event)
  const { sessionId } = body

  if (!sessionId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: sessionId',
    })
  }

  const pcs = await vault.listEntities('pc')
  db.ensureCombatState(Number(sessionId), pcs.length)

  return db.getCombatState(Number(sessionId))
})
