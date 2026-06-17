import { createError, setResponseHeader, sendStream } from 'h3'
import { createReadStream } from 'fs'
import { uploadManager } from '~/server/api/ai/upload.post'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing upload ID' })
  }

  const resolved = uploadManager.resolve(id)
  if (!resolved) {
    throw createError({ statusCode: 404, statusMessage: 'Image not found or expired' })
  }

  setResponseHeader(event, 'Content-Type', resolved.mimeType)
  setResponseHeader(event, 'Cache-Control', 'private, max-age=3600')
  return sendStream(event, createReadStream(resolved.path))
})
