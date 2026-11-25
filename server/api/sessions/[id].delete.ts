import type { Database } from '~/server/utils/db'
import { removeTableImage } from '~/server/utils/tableImages'

// Only unplayed sessions can be deleted; played ones carry timeline and recap history.
export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const session = db.getSession(id)
  if (!session) throw createError({ statusCode: 404, statusMessage: 'Session not found' })
  if (session.phase !== 'prep' && session.phase !== 'ready') {
    throw createError({ statusCode: 409, statusMessage: 'Only sessions that have not been played can be deleted' })
  }
  removeTableImage(db, event.context.campaign.slug, 'session', String(id))
  db.deleteSession(id)
  return { ok: true }
})
