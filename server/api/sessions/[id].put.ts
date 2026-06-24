import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }

  const body = (await readBody(event)) ?? {}
  const { phase, title } = body

  if (phase) db.updateSessionPhase(id, phase)
  if (title !== undefined) db.updateSessionTitle(id, title)

  return db.getSession(id)
})
