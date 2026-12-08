import type { Database } from '~/server/utils/db'
import { beatSnapshot, emitQuillBeatChange } from '~/server/utils/beatChangeDispatch'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const before = db.getSceneBeat(id)
  const allowed = ['description', 'anchorHeader', 'sortOrder']
  const updates = Object.fromEntries(
    Object.entries(body).filter(([k]) => allowed.includes(k)),
  )
  db.updateSceneBeat(id, updates)
  const after = db.getSceneBeat(id)
  if (after) {
    emitQuillBeatChange(event, {
      action: 'update',
      kind: 'beat',
      sceneSlug: slug,
      ...(before ? { before: beatSnapshot(before) } : {}),
      after: beatSnapshot(after),
    })
  }
  return { ok: true }
})
