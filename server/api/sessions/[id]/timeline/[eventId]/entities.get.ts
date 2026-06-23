import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const eventId = Number(getRouterParam(event, 'eventId'))
  return db.getTimelineEventEntities(eventId)
})
