import type { Database } from '~/server/utils/db'
import { beatSnapshot, emitQuillBeatChange } from '~/server/utils/beatChangeDispatch'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const body = await readBody(event)
  const { description, anchorHeader, sortOrder } = body

  if (!description) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: description' })
  }

  const created = db.createSceneBeat({
    sceneSlug: slug,
    description,
    anchorHeader: anchorHeader ?? null,
    sortOrder: sortOrder ?? 0,
  })
  emitQuillBeatChange(event, {
    action: 'create',
    kind: 'beat',
    sceneSlug: slug,
    after: beatSnapshot(created),
  })
  return created
})
