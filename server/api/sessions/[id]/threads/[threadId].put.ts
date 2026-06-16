import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const threadId = Number(getRouterParam(event, 'threadId'))
  const sessionId = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  db.updateThread(threadId, body)

  const threads = db.getThreads(sessionId)
  const updated = threads.find((t) => t.id === threadId)
  return updated ?? { success: true }
})
