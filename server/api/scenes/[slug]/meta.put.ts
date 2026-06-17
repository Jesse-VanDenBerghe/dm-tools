import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const body = await readBody<{ hook?: string; linkedEntities?: string[] }>(event)
  return db.upsertSceneMeta(slug, body)
})
