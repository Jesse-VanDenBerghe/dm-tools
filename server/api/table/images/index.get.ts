import { TABLE_IMAGE_OWNER_TYPES } from '~/server/utils/tableImages'
import type { TableImageOwnerType } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const { db } = event.context
  const { ownerType, ownerRef } = getQuery(event) as Record<string, unknown>
  if (!TABLE_IMAGE_OWNER_TYPES.includes(ownerType as TableImageOwnerType)) throw createError({ statusCode: 400, statusMessage: 'Invalid ownerType' })
  if (typeof ownerType !== 'string' || typeof ownerRef !== 'string') throw createError({ statusCode: 400, statusMessage: 'ownerType and ownerRef must be strings' })
  if (!ownerRef) throw createError({ statusCode: 400, statusMessage: 'ownerRef is required' })
  return { filename: db.getTableImage(ownerType as TableImageOwnerType, ownerRef), crop: db.getTableImageCrop(ownerType as TableImageOwnerType, ownerRef) }
})
