import { unlinkSync } from 'fs'
import { join } from 'path'
import { tableImagesDir, TABLE_IMAGE_OWNER_TYPES } from '~/server/utils/tableImages'
import type { TableImageOwnerType } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const { db, campaign } = event.context
  const { ownerType, ownerRef } = getQuery(event) as Record<string, unknown>
  if (!TABLE_IMAGE_OWNER_TYPES.includes(ownerType as TableImageOwnerType)) throw createError({ statusCode: 400, statusMessage: 'Invalid ownerType' })
  if (typeof ownerType !== 'string' || typeof ownerRef !== 'string') throw createError({ statusCode: 400, statusMessage: 'ownerType and ownerRef must be strings' })
  if (!ownerRef) throw createError({ statusCode: 400, statusMessage: 'ownerRef is required' })

  const cleared = db.clearTableImage(ownerType as TableImageOwnerType, ownerRef)
  if (cleared) { try { unlinkSync(join(tableImagesDir(campaign.slug), cleared)) } catch { /* already gone */ } }
  return { ok: true }
})
