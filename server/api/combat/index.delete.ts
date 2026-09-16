import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { sessionId } = body

  if (!sessionId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: sessionId',
    })
  }

  const state = db.getCombatState(sessionId)
  db.endCombat(sessionId)
  db.addTimelineEvent(sessionId, {
    eventType: 'combat_ended',
    content: `Combat ended${state ? ` · Round ${state.round} · Fear ${state.fear}` : ''}`,
    sceneSlug: db.getActiveSceneSlug(sessionId),
  })

  return { success: true }
})
