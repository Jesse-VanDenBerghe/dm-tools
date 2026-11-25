import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { beatId, outcomeId, customOutcome } = body ?? {}

  if (!Number.isSafeInteger(id) || !db.getSession(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Session not found' })
  }
  if (!Number.isSafeInteger(beatId) || beatId <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid beatId' })
  }
  const beat = db.getSceneBeat(beatId)
  if (!beat) {
    throw createError({ statusCode: 404, statusMessage: 'Scene beat not found' })
  }
  if (outcomeId != null && (!Number.isSafeInteger(outcomeId) || outcomeId <= 0)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid outcomeId' })
  }
  if (customOutcome != null && (typeof customOutcome !== 'string' || !customOutcome.trim())) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid customOutcome' })
  }
  if (outcomeId != null && customOutcome != null) {
    throw createError({ statusCode: 400, statusMessage: 'Choose outcomeId or customOutcome, not both' })
  }
  const outcome = outcomeId != null ? db.getBeatOutcomes(beatId).find(item => item.id === outcomeId) : undefined
  if (outcomeId != null && !outcome) {
    throw createError({ statusCode: 400, statusMessage: 'Outcome does not belong to this beat' })
  }

  return db.transaction(() => {
    const usage = db.markBeatUsed(id, { beatId, outcomeId, customOutcome: customOutcome?.trim() })
    const description = outcome?.description ?? customOutcome?.trim()
    db.addTimelineEvent(id, {
      eventType: description ? 'beat_outcome' : 'beat',
      content: description ? `${beat.description} -- ${description}` : beat.description,
      beatId,
      sceneSlug: beat.sceneSlug,
    })
    return usage
  })
})
