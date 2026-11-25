import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { outcome, sceneName } = body

  const currentSlug = db.getActiveSceneSlug(id)
  if (!currentSlug) {
    throw createError({ statusCode: 400, statusMessage: 'No active scene to deactivate' })
  }

  db.setActiveSceneSlug(id, null)

  const content = outcome
    ? `${sceneName ?? currentSlug} -- ${outcome}`
    : sceneName ?? currentSlug

  const timelineEvent = db.addTimelineEvent(id, {
    eventType: 'scene_closed',
    content,
    sceneSlug: currentSlug,
    metadata: {
      outcome: typeof outcome === 'string' ? outcome : '',
      sceneName: sceneName ?? currentSlug,
    },
  })

  return { activeSceneSlug: null, timelineEvent }
})
