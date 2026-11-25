import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(sessionId)) throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })
  if (!db.getSession(sessionId)) throw createError({ statusCode: 404, statusMessage: 'Session not found' })
  db.clearTableReveal(sessionId)
  return { ok: true }
})
