import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { orderedIds } = body

  if (!Array.isArray(orderedIds)) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: orderedIds (array)' })
  }

  db.reorderFlowBlocks(id, orderedIds)
  return { ok: true }
})
