import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const situationId = Number(getRouterParam(event, 'situationId'))
  const body = await readBody(event)

  db.updateSituation(situationId, body)

  const sessionId = Number(getRouterParam(event, 'id'))
  const situations = db.getSituations(sessionId)
  const updated = situations.find((s) => s.id === situationId)
  return updated ?? { success: true }
})
