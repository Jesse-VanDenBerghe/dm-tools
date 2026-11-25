import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) throw createError({ statusCode: 404, statusMessage: 'Session not found' })

  const body = await readBody(event)

  const allowed = ['playerRecap', 'stateSnapshot', 'currentStep', 'completedSteps']
  const updates = Object.fromEntries(
    Object.entries(body).filter(([k]) => allowed.includes(k))
  )

  db.upsertSessionRecap(id, updates as { playerRecap?: string; stateSnapshot?: string; currentStep?: string })
  return db.getSessionRecap(id)
})
