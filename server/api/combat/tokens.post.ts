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
  const before = db.getCombatState(sessionId)!
  db.updateFearHope(sessionId, { fear, hope, round })
  const after = db.getCombatState(sessionId)!
  if (fear !== undefined && before.fear !== after.fear) {
    db.addTimelineEvent(sessionId, {
      eventType: 'fear_changed',
      content: `Fear ${after.fear > before.fear ? 'gained' : 'spent'}: ${before.fear} → ${after.fear}`,
      sceneSlug: db.getActiveSceneSlug(sessionId),
    })
  }
  if (round !== undefined && before.round !== after.round) {
    db.addTimelineEvent(sessionId, {
      eventType: 'combat_round',
      content: `Combat round ${before.round} → ${after.round}`,
      sceneSlug: db.getActiveSceneSlug(sessionId),
    })
  }
  return after
})
