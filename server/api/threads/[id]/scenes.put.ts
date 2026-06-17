import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const thread = db.getThread(id)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${id}` })
  }

  const { sceneSlugs } = body
  if (!Array.isArray(sceneSlugs)) {
    throw createError({ statusCode: 400, statusMessage: 'sceneSlugs must be an array' })
  }

  db.setThreadScenes(id, sceneSlugs)
  return db.getThreadScenes(id)
})
