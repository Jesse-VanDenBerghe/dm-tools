import type { Database } from '~/server/utils/db'
import { beatOutcomeSnapshot, emitQuillBeatChange } from '~/server/utils/beatChangeDispatch'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { description, sortOrder } = body

  if (!description) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: description' })
  }

  const parent = db.getSceneBeat(id)
  const created = db.createBeatOutcome({
    beatId: id,
    description,
    sortOrder: sortOrder ?? 0,
  })
  emitQuillBeatChange(event, {
    action: 'create',
    kind: 'beat_outcome',
    sceneSlug: slug,
    ...(parent ? { beatDescription: parent.description } : {}),
    after: beatOutcomeSnapshot(created),
  })
  return created
})
