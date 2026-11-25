import type { Database } from '~/server/utils/db'
import { combatId } from '~/server/utils/combatAttacks'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = combatId(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }
  if (session.phase !== 'prep' && session.phase !== 'ready') {
    throw createError({ statusCode: 400, statusMessage: 'Session must be in prep or ready phase to start' })
  }

  try {
    return db.startSession(id)
  } catch (e: unknown) {
    throw createError({ statusCode: 409, statusMessage: (e as Error).message })
  }
})
