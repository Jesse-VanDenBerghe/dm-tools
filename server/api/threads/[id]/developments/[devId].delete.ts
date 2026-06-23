import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const threadId = Number(getRouterParam(event, 'id'))
  const devId = Number(getRouterParam(event, 'devId'))

  if (!threadId || !devId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing threadId or devId' })
  }

  const thread = db.getThread(threadId)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${threadId}` })
  }

  db.deleteThreadDevelopment(devId)
  return { ok: true }
})
