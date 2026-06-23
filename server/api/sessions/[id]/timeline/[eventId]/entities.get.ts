import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const eventId = Number(getRouterParam(event, 'eventId'))

  if (isNaN(eventId)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid event ID' })
  }

  const existing = db.getTimelineEvent(eventId)
  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: `Timeline event not found: ${eventId}` })
  }

  return db.getTimelineEventEntities(eventId)
})
