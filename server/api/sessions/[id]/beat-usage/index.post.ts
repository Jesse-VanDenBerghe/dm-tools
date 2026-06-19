import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { beatId, outcomeId, customOutcome } = body

  if (!beatId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: beatId' })
  }

  return db.markBeatUsed(id, { beatId, outcomeId, customOutcome })
})
