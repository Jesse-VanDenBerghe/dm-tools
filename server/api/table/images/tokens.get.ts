import { tokenOwnerType } from '~/server/utils/tableImages'
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const raw = getQuery(event).ownerType
  const db = event.context.db as Database
  // scenes have a picture (their cover) instead of token art; served the same way, without a crop
  if (raw === 'scene') return Object.fromEntries(db.listSceneCovers().map(r => [r.ref, { url: `/api/table/images/${r.filename}`, crop: null }]))
  const ownerType = tokenOwnerType(raw)
  if (!ownerType) throw createError({ statusCode: 400, statusMessage: 'ownerType must be an entity token owner type or scene' })
  return Object.fromEntries(db.listTokenImages(ownerType).map(r =>
    [r.ref, { url: `/api/table/images/${r.filename}`, crop: r.crop }]))
})
