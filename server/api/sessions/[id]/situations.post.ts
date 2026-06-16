import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { name, description, situationType, triggerHint, linkedEntities } = body

  if (!name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: name',
    })
  }

  return db.addSituation(id, {
    name,
    description,
    situationType,
    triggerHint,
    linkedEntities,
  })
})
