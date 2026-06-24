import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }
  if (session.phase !== 'ready') {
    throw createError({ statusCode: 400, statusMessage: 'Session must be in ready phase' })
  }

  db.updateSessionPhase(id, 'prep')
  return db.getSession(id)
})
