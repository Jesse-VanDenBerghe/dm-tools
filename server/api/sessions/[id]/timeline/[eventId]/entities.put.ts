import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const eventId = Number(getRouterParam(event, 'eventId'))

  if (isNaN(eventId)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid event ID' })
  }

  const existing = db.getTimelineEvent(eventId)
  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: `Timeline event not found: ${eventId}` })
  }

  const body = await readBody(event)
  const { entities } = body

  if (!Array.isArray(entities)) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: entities (array)' })
  }

  for (const e of entities) {
    if (!e.entityType || !e.entitySlug) {
      throw createError({ statusCode: 400, statusMessage: 'Each entity must have entityType and entitySlug' })
    }
  }

  db.setTimelineEventEntities(eventId, entities)
  return db.getTimelineEventEntities(eventId)
})
