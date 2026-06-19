import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const oid = Number(getRouterParam(event, 'oid'))
  db.deleteBeatOutcome(oid)
  return { ok: true }
})
