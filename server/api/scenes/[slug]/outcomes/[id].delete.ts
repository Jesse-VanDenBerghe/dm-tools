import type { Database } from '~/server/utils/db'
import { emitQuillBeatChange, sceneOutcomeSnapshot } from '~/server/utils/beatChangeDispatch'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const id = Number(getRouterParam(event, 'id'))
  const before = db.getSceneOutcomes(slug).find(o => o.id === id)
  db.deleteSceneOutcome(id)
  emitQuillBeatChange(event, {
    action: 'delete',
    kind: 'scene_outcome',
    sceneSlug: slug,
    before: before ? sceneOutcomeSnapshot(before) : { id },
  })
  return { ok: true }
})
