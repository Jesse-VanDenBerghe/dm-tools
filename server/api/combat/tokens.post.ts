export default defineEventHandler(async (event) => {
  const { db } = event.context
  const body = await readBody(event)
  const { sessionId, fear, hope, round } = body

  if (!sessionId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: sessionId',
    })
  }

  db.ensureCombatState(sessionId)
  // Fear, Hope and rounds are live counters, not story: they are not logged to the timeline
  db.updateFearHope(sessionId, { fear, hope, round })
  const after = db.getCombatState(sessionId)!
  return after
})
