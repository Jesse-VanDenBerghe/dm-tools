import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { phase } = body

  if (!phase) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: phase',
    })
  }

  const session = db.getSession(id)
  if (!session) {
    throw createError({
      statusCode: 404,
      statusMessage: `Session not found: ${id}`,
    })
  }

  db.updateSessionPhase(id, phase)
  return db.getSession(id)
})
