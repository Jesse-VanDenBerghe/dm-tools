import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const eventId = Number(getRouterParam(event, 'eventId'))
  const body = await readBody(event)

  const allowed = ['editedContent', 'deleted']
  const updates: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) updates[key] = body[key]
  }

  db.updateTimelineEvent(eventId, updates as { editedContent?: string | null; deleted?: boolean })
  return { ok: true }
})
