import type { Database } from '~/server/utils/db'
import { removeSceneImage } from '~/server/utils/tableImages'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getQuery(event).id)
  if (!Number.isInteger(id)) throw createError({ statusCode: 400, statusMessage: 'id is required' })
  if (!removeSceneImage(db, event.context.campaign.slug, getRouterParam(event, 'slug')!, id)) throw createError({ statusCode: 404, statusMessage: 'Image not found' })
  return { ok: true }
})
