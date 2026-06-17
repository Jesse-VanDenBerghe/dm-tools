import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const thread = db.getThread(id)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${id}` })
  }

  db.updateThread(id, body)
  return db.getThread(id)
})
