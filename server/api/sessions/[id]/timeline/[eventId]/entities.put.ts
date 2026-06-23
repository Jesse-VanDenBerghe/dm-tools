import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const eventId = Number(getRouterParam(event, 'eventId'))
  const body = await readBody(event)
  const { entities } = body

  if (!Array.isArray(entities)) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: entities (array)' })
  }

  db.setTimelineEventEntities(eventId, entities)
  return db.getTimelineEventEntities(eventId)
})
