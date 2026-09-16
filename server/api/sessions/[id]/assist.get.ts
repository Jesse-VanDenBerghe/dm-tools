import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(sessionId)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })
  }

  const handoff = getQuery(event).handoff === '1'
  const activeScene = db.getActiveSceneSlug(sessionId)
  return {
    followUps: db.listFollowUps(handoff
      ? { statuses: ['open', 'deferred'] }
      : { sessionId }),
    countdowns: db.listCountdowns(sessionId, activeScene),
    watchItems: db.listWatchItems(),
    spotlight: db.listSpotlight(sessionId),
    references: db.listSessionReferences(sessionId),
  }
})
