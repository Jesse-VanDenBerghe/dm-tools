import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { eventType, content, entityRef } = body

  if (!eventType || !content) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: eventType, content',
    })
  }

  return db.addTimelineEvent(id, {
    eventType,
    content,
    entityRef,
  })
})
