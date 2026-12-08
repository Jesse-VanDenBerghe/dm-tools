import type { Database } from '~/server/utils/db'
import { beatSnapshot, emitQuillBeatChange } from '~/server/utils/beatChangeDispatch'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const id = Number(getRouterParam(event, 'id'))
  const before = db.getSceneBeat(id)
  db.deleteSceneBeat(id)
  emitQuillBeatChange(event, {
    action: 'delete',
    kind: 'beat',
    sceneSlug: slug,
    before: before ? beatSnapshot(before) : { id },
  })
  return { ok: true }
})
