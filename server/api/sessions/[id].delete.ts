import type { Database } from '~/server/utils/db'
import { removeTableImage } from '~/server/utils/tableImages'

// Deletes the session's DB state and table image. A finished session's vault note is left alone.
export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const session = db.getSession(id)
  if (!session) throw createError({ statusCode: 404, statusMessage: 'Session not found' })
  removeTableImage(db, event.context.campaign.slug, 'session', String(id))
  db.deleteSession(id)
  return { ok: true }
})
