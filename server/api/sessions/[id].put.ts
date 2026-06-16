import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { phase } = body

  if (!phase) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: phase',
    })
  }

  const session = db.getSession(id)
  if (!session) {
    throw createError({
      statusCode: 404,
      statusMessage: `Session not found: ${id}`,
    })
  }

  db.updateSessionPhase(id, phase)
  return db.getSession(id)
})
