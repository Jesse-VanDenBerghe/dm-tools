import type { Database } from '~/server/utils/db'
import { emitQuillBeatChange, sceneOutcomeSnapshot } from '~/server/utils/beatChangeDispatch'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const body = await readBody(event)
  const { title, description, sortOrder } = body

  if (!title) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: title' })
  }

  const created = db.createSceneOutcome({
    sceneSlug: slug,
    title,
    description,
    sortOrder: sortOrder ?? 0,
  })
  emitQuillBeatChange(event, {
    action: 'create',
    kind: 'scene_outcome',
    sceneSlug: slug,
    after: sceneOutcomeSnapshot(created),
  })
  return created
})
