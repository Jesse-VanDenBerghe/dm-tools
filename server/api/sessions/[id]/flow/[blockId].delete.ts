import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const blockId = Number(getRouterParam(event, 'blockId'))
  db.deleteFlowBlock(blockId)
  return { ok: true }
})
