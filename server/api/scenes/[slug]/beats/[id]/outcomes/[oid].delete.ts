import type { Database } from '~/server/utils/db'
import { beatOutcomeSnapshot, emitQuillBeatChange } from '~/server/utils/beatChangeDispatch'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const id = Number(getRouterParam(event, 'id'))
  const oid = Number(getRouterParam(event, 'oid'))
  const parent = db.getSceneBeat(id)
  const before = db.getBeatOutcomes(id).find(o => o.id === oid)
  db.deleteBeatOutcome(oid)
  emitQuillBeatChange(event, {
    action: 'delete',
    kind: 'beat_outcome',
    sceneSlug: slug,
    ...(parent ? { beatDescription: parent.description } : {}),
    before: before ? beatOutcomeSnapshot(before) : { id: oid },
  })
  return { ok: true }
})
