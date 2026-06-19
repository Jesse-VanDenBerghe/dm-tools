import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const allowed = ['title', 'description', 'sortOrder']
  const updates = Object.fromEntries(
    Object.entries(body).filter(([k]) => allowed.includes(k))
  )
  db.updateSceneOutcome(id, updates)
  return { ok: true }
})
