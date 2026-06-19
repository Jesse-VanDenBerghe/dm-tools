import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { description, sortOrder } = body

  if (!description) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: description' })
  }

  return db.createBeatOutcome({
    beatId: id,
    description,
    sortOrder: sortOrder ?? 0,
  })
})
