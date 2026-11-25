import { TABLE_IMAGE_OWNER_TYPES } from '~/server/utils/tableImages'
import type { TableImageOwnerType } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const { db } = event.context
  const { ownerType, ownerRef } = getQuery(event) as Record<string, string>
  if (!TABLE_IMAGE_OWNER_TYPES.includes(ownerType as TableImageOwnerType)) throw createError({ statusCode: 400, statusMessage: 'Invalid ownerType' })
  if (!ownerRef) throw createError({ statusCode: 400, statusMessage: 'ownerRef is required' })
  return { filename: db.getTableImage(ownerType as TableImageOwnerType, ownerRef) }
})
