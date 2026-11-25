import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))
  const body = await readBody<{ eventIds?: unknown }>(event)

  if (!Number.isSafeInteger(sessionId) || !Array.isArray(body?.eventIds)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid timeline order' })
  }
  if (!db.getSession(sessionId)) {
    throw createError({ statusCode: 404, statusMessage: 'Session not found' })
  }

  const eventIds = body.eventIds
  if (!eventIds.every((id: unknown) => Number.isSafeInteger(id))) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid timeline order' })
  }

  const currentIds = db.getTimelineEvents(sessionId).map(timelineEvent => timelineEvent.id)
  if (eventIds.length !== currentIds.length || new Set(eventIds).size !== eventIds.length || currentIds.some(id => !eventIds.includes(id))) {
    throw createError({ statusCode: 400, statusMessage: 'Timeline order must include every event exactly once' })
  }

  db.reorderTimelineEvents(sessionId, eventIds)
  return { ok: true }
})
