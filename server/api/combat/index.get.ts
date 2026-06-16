import { db } from '~/server/utils/dbInstance'

export default defineEventHandler((event) => {
  const { sessionId } = getQuery(event)

  if (!sessionId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required query parameter: sessionId',
    })
  }

  const id = Number(sessionId)
  const state = db.getCombatState(id) ?? null
  const combatants = db.getCombatants(id)

  return { state, combatants }
})
