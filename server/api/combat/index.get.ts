import type { Database } from '~/server/utils/db'
import { mapTokenImages, tokenImages } from '~/server/utils/tableTokens'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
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
  const mapTokens = db.listMapTokens(id)

  return {
    state,
    combatants,
    tokenImages: tokenImages(db, combatants),
    mapTokens,
    mapTokenImages: mapTokenImages(db, mapTokens),
  }
})
