import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { sceneSlug, sceneName } = body

  if (!sceneSlug) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: sceneSlug' })
  }

  db.setActiveSceneSlug(id, sceneSlug)

  const timelineEvent = db.addTimelineEvent(id, {
    eventType: 'scene_activated',
    content: sceneName ?? sceneSlug,
    sceneSlug,
  })

  return { activeSceneSlug: sceneSlug, timelineEvent }
})
