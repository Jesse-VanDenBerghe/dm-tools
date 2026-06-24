import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { orderedIds } = body

  if (!Array.isArray(orderedIds) || orderedIds.some((id: unknown) => typeof id !== 'number')) {
    throw createError({ statusCode: 400, statusMessage: 'orderedIds must be an array of numbers' })
  }

  db.reorderSessions(orderedIds)
  return { ok: true }
})
