import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const thread = db.getThread(id)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${id}` })
  }

  const allowed = ['title', 'description', 'priority', 'status', 'concludedAt']
  const updates = Object.fromEntries(
    Object.entries(body).filter(([k]) => allowed.includes(k))
  )
  db.updateThread(id, updates)
  return db.getThread(id)
})
