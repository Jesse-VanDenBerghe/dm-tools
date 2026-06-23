import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const threadId = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { entities } = body

  if (!Array.isArray(entities)) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: entities (array)' })
  }

  const thread = db.getThread(threadId)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${threadId}` })
  }

  db.setThreadEntities(threadId, entities)
  return db.getThreadEntities(threadId)
})
