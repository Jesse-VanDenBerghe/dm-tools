import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { title, description, priority, sourceSessionId } = body

  if (!title) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: title' })
  }

  if (priority && !['urgent', 'active', 'background'].includes(priority)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid priority. Must be: urgent, active, or background' })
  }

  return db.createThread({ title, description, priority, sourceSessionId })
})
