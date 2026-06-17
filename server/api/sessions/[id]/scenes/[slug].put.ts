import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))
  const sceneSlug = getRouterParam(event, 'slug')!
  const body = await readBody(event)

  db.updateSessionScene(sessionId, sceneSlug, body)
  const scenes = db.getSessionScenes(sessionId)
  return scenes.find(s => s.sceneSlug === sceneSlug)
})
