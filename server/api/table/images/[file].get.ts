import { createReadStream, existsSync } from 'fs'
import { join, extname } from 'path'
import { tableImagesDir } from '~/server/utils/tableImages'

const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }

export default defineEventHandler((event) => {
  const file = getRouterParam(event, 'file') || ''
  if (!/^[\w-]+\.(png|jpe?g|webp)$/.test(file)) throw createError({ statusCode: 400, statusMessage: 'Invalid file name' })
  const path = join(tableImagesDir(event.context.campaign.slug), file)
  if (!existsSync(path)) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  setHeader(event, 'Content-Type', MIME[extname(file)])
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  return sendStream(event, createReadStream(path))
})
