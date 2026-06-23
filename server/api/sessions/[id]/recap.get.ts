import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  return db.getSessionRecap(id) ?? { sessionId: id, playerRecap: null, stateSnapshot: null, currentStep: 'timeline' }
})
