import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({
      statusCode: 404,
      statusMessage: `Session not found: ${id}`,
    })
  }

  const timeline = db.getTimelineEvents(id)
  const combatState = db.getCombatState(id) ?? null
  const combatants = db.getCombatants(id)

  return {
    ...session,
    timeline,
    combatState,
    combatants,
  }
})
