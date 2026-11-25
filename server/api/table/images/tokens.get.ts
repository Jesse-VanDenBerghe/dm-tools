import { tokenOwnerType } from '~/server/utils/tableImages'
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const ownerType = tokenOwnerType(getQuery(event).ownerType)
  if (!ownerType) throw createError({ statusCode: 400, statusMessage: 'ownerType must be pc_token, adversary_token or npc_token' })
  return Object.fromEntries((event.context.db as Database).listTokenImages(ownerType).map(r =>
    [r.ref, { url: `/api/table/images/${r.filename}`, crop: r.crop }]))
})
