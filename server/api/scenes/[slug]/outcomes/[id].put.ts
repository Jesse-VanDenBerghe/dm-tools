import type { Database } from '~/server/utils/db'
import { emitQuillBeatChange, sceneOutcomeSnapshot } from '~/server/utils/beatChangeDispatch'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const before = db.getSceneOutcomes(slug).find(o => o.id === id)
  const allowed = ['title', 'description', 'sortOrder']
  const updates = Object.fromEntries(
    Object.entries(body).filter(([k]) => allowed.includes(k)),
  )
  db.updateSceneOutcome(id, updates)
  const after = db.getSceneOutcomes(slug).find(o => o.id === id)
  if (after) {
    emitQuillBeatChange(event, {
      action: 'update',
      kind: 'scene_outcome',
      sceneSlug: slug,
      ...(before ? { before: sceneOutcomeSnapshot(before) } : {}),
      after: sceneOutcomeSnapshot(after),
    })
  }
  return { ok: true }
})
