import type { Database } from '~/server/utils/db'

// { order: number[] } reorders the gallery; { shown: number | null } picks what the table shows.
export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const body = await readBody<{ order?: unknown; shown?: unknown }>(event)
  if (body?.order !== undefined) {
    if (!Array.isArray(body.order) || !body.order.every(Number.isInteger)) throw createError({ statusCode: 400, statusMessage: 'order must be an array of ids' })
    db.updateSceneImageOrder(slug, body.order as number[])
  }
  if (body?.shown !== undefined) {
    if (body.shown !== null && !Number.isInteger(body.shown)) throw createError({ statusCode: 400, statusMessage: 'shown must be an id or null' })
    db.setShownSceneImage(slug, body.shown as number | null)
  }
  return { ok: true }
})
