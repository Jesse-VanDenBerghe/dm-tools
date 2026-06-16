import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { sessionId } = body

  if (!sessionId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: sessionId',
    })
  }

  db.advanceTurn(sessionId)

  const state = db.getCombatState(sessionId)
  const combatants = db.getCombatants(sessionId)

  return { state, combatants }
})
