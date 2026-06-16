import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { description, priority } = body

  if (!description) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: description',
    })
  }

  return db.addThread(id, {
    description,
    priority,
  })
})
