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

  if ('content' in body && (typeof body.content !== 'string' || !body.content.trim())) {
    throw createError({ statusCode: 400, statusMessage: 'Content must be non-empty text' })
  }
  const allowed = ['editedContent', 'deleted', 'content']
  const updates: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) updates[key] = body[key]
  }

  db.updateTimelineEvent(eventId, updates as { editedContent?: string | null; deleted?: boolean; content?: string })
  return { ok: true }
})
