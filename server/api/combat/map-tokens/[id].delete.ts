import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  if (!db.getMapToken(id)) throw createError({ statusCode: 404, statusMessage: 'Map token not found' })
  db.deleteMapToken(id)
  return { ok: true }
})
