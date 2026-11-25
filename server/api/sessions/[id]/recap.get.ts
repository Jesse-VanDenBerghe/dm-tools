import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) throw createError({ statusCode: 404, statusMessage: 'Session not found' })

  return db.getSessionRecap(id) ?? { sessionId: id, playerRecap: null, stateSnapshot: null, currentStep: 'timeline', completedSteps: [] }
})
