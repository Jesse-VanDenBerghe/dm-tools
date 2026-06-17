import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const thread = db.getThread(id)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${id}` })
  }

  db.deleteThread(id)
  return { success: true }
})
