import type { Database } from '~/server/utils/db'
import { beatOutcomeSnapshot, emitQuillBeatChange } from '~/server/utils/beatChangeDispatch'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const id = Number(getRouterParam(event, 'id'))
  const oid = Number(getRouterParam(event, 'oid'))
  const body = await readBody(event)

  const parent = db.getSceneBeat(id)
  const before = db.getBeatOutcomes(id).find(o => o.id === oid)
  const allowed = ['description', 'sortOrder']
  const updates = Object.fromEntries(
    Object.entries(body).filter(([k]) => allowed.includes(k)),
  )
  db.updateBeatOutcome(oid, updates)
  const after = db.getBeatOutcomes(id).find(o => o.id === oid)
  if (after) {
    emitQuillBeatChange(event, {
      action: 'update',
      kind: 'beat_outcome',
      sceneSlug: slug,
      ...(parent ? { beatDescription: parent.description } : {}),
      ...(before ? { before: beatOutcomeSnapshot(before) } : {}),
      after: beatOutcomeSnapshot(after),
    })
  }
  return { ok: true }
})
