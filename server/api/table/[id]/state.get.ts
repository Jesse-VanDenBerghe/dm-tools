import type { Database } from '~/server/utils/db'

// Player-safe snapshot: only what the table is allowed to see.
export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(sessionId)) throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })

  const state = db.getCombatState(sessionId)
  return {
    fear: db.getCampaignFear() ?? state?.fear ?? 0,
    countdowns: db.listCountdowns(sessionId, db.getActiveSceneSlug(sessionId))
      .filter(c => c.active)
      .map(({ id, label, current, max }) => ({ id, label, current, max })),
    party: db.getCombatants(sessionId)
      .filter(c => c.isPlayer)
      .map(c => ({ id: c.id, name: c.name, hp: c.currentHp, maxHp: c.maxHp, stress: c.currentStress, maxStress: c.maxStress, hope: c.currentHope })),
  }
})
