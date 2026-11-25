import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'
import { syncSessionPcCombatants } from '~/server/utils/combatRoster'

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
  await syncSessionPcCombatants(db, vault, Number(sessionId))

  return db.getCombatState(Number(sessionId))
})
