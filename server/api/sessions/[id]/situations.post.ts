import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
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
