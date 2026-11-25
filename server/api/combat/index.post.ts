import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'
import { startSceneCombat, syncSessionPcCombatants } from '~/server/utils/combatRoster'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const body = await readBody(event)
  const { sessionId, sceneSlug, endActiveCombat } = body

  if (!Number.isInteger(sessionId) || sessionId < 1) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid sessionId',
    })
  }

  if (endActiveCombat !== undefined && typeof endActiveCombat !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid endActiveCombat' })
  }
  if (sceneSlug !== undefined) {
    if (typeof sceneSlug !== 'string' || !sceneSlug.trim()) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid sceneSlug' })
    }
    return startSceneCombat(db, vault, sessionId, sceneSlug, endActiveCombat ?? false)
  }

  const pcs = await vault.listEntities('pc')
  db.ensureCombatState(sessionId, pcs.length)
  db.startCombat(sessionId)
  await syncSessionPcCombatants(db, vault, sessionId)

  db.addTimelineEvent(sessionId, {
    eventType: 'combat_started',
    content: 'Combat started',
    sceneSlug: db.getActiveSceneSlug(sessionId),
  })

  const state = db.getCombatState(sessionId)
  const combatants = db.getCombatants(sessionId)

  return { state, combatants }
})
