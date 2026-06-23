import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const threadId = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { sessionId, content } = body

  if (!sessionId || !content) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required fields: sessionId, content' })
  }

  const thread = db.getThread(threadId)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${threadId}` })
  }

  return db.addThreadDevelopment(threadId, sessionId, content)
})
