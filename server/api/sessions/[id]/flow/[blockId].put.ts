import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const blockId = Number(getRouterParam(event, 'blockId'))
  const body = await readBody(event)

  const allowed = ['content', 'sortOrder', 'blockType', 'sceneSlug']
  const updates = Object.fromEntries(
    Object.entries(body).filter(([k]) => allowed.includes(k))
  )
  db.updateFlowBlock(blockId, updates)
  return { ok: true }
})
