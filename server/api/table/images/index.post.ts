import { mkdirSync, writeFileSync, unlinkSync } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { tableImagesDir, TABLE_IMAGE_OWNER_TYPES } from '~/server/utils/tableImages'
import type { TableImageOwnerType } from '~/server/utils/db'

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

export default defineEventHandler(async (event) => {
  const { db, campaign } = event.context
  const parts = await readMultipartFormData(event)
  const field = (n: string) => parts?.find(p => p.name === n)?.data?.toString().trim() || ''
  const ownerType = field('ownerType') as TableImageOwnerType
  const ownerRef = field('ownerRef')
  const file = parts?.find(p => p.name === 'file')

  if (!TABLE_IMAGE_OWNER_TYPES.includes(ownerType)) throw createError({ statusCode: 400, statusMessage: 'Invalid ownerType' })
  if (!ownerRef) throw createError({ statusCode: 400, statusMessage: 'ownerRef is required' })
  if (!file?.data?.length || !file.type) throw createError({ statusCode: 400, statusMessage: 'Missing file' })
  const ext = EXT[file.type]
  if (!ext) throw createError({ statusCode: 400, statusMessage: `Invalid file type: ${file.type}` })

  const dir = tableImagesDir(campaign.slug)
  mkdirSync(dir, { recursive: true })
  const filename = `${randomUUID()}.${ext}`
  writeFileSync(join(dir, filename), file.data)

  const replaced = db.setTableImage(ownerType, ownerRef, filename)
  if (replaced) { try { unlinkSync(join(dir, replaced)) } catch { /* already gone */ } }
  return { filename }
})
