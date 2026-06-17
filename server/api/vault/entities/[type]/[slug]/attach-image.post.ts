import { uploadManager } from '~/server/api/ai/upload.post'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const entityType = getRouterParam(event, 'type')
  const slug = getRouterParam(event, 'slug')

  if (!entityType || !slug) {
    throw createError({ statusCode: 400, statusMessage: 'Missing entity type or slug' })
  }

  const { uploadId, filename } = await readBody(event)

  if (!uploadId || !filename) {
    throw createError({ statusCode: 400, statusMessage: 'Missing uploadId or filename' })
  }

  const resolved = uploadManager.resolve(uploadId)
  if (!resolved) {
    throw createError({ statusCode: 404, statusMessage: 'Upload not found or expired' })
  }

  const vault = event.context.vault as VaultService
  await vault.attachImage(entityType, slug, resolved.path, filename)

  return { success: true }
})
