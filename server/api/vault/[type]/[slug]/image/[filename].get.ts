import { existsSync, createReadStream } from 'fs'
import { extname } from 'path'
import type { VaultService } from '~/server/utils/vault'

const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
}

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!
  const filename = getRouterParam(event, 'filename')!

  const entity = await vault.readEntity(type, slug)
  const name = String(entity.data.name ?? slug)
  const imagePath = vault.entityImagePath(type, name, filename)

  if (!existsSync(imagePath)) {
    throw createError({ statusCode: 404, statusMessage: 'Image not found' })
  }

  const ext = extname(filename).toLowerCase()
  const mimeType = MIME_TYPES[ext] || 'application/octet-stream'

  setHeader(event, 'Content-Type', mimeType)
  setHeader(event, 'Cache-Control', 'public, max-age=3600')

  return sendStream(event, createReadStream(imagePath))
})
