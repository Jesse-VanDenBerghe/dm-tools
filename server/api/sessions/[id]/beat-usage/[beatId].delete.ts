import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))
  const beatId = Number(getRouterParam(event, 'beatId'))

  db.deleteBeatUsage(sessionId, beatId)

  const events = db.getTimelineEvents(sessionId)
  for (const ev of events) {
    if (ev.beatId === beatId) {
      db.deleteTimelineEvent(ev.id)
    }
  }

  return { ok: true }
})
