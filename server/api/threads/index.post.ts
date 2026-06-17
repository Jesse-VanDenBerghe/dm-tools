import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { description, priority, sourceSessionId } = body

  if (!description) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: description' })
  }

  return db.createThread({ description, priority, sourceSessionId })
})
