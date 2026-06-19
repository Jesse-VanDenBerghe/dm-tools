import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const oid = Number(getRouterParam(event, 'oid'))
  const body = await readBody(event)

  const allowed = ['description', 'sortOrder']
  const updates = Object.fromEntries(
    Object.entries(body).filter(([k]) => allowed.includes(k))
  )
  db.updateBeatOutcome(oid, updates)
  return { ok: true }
})
