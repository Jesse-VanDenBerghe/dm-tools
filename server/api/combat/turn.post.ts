import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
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
