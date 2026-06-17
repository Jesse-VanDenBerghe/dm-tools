import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))
  const sceneSlug = getRouterParam(event, 'slug')!
  const body = await readBody(event)

  const allowed = ['role', 'annotation', 'sortOrder']
  const updates = Object.fromEntries(
    Object.entries(body).filter(([k]) => allowed.includes(k))
  )
  db.updateSessionScene(sessionId, sceneSlug, updates)
  const scenes = db.getSessionScenes(sessionId)
  return scenes.find(s => s.sceneSlug === sceneSlug)
})
