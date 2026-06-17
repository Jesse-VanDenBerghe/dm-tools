import { createError, readMultipartFormData } from 'h3'
import { createUploadManager } from '~/server/utils/uploadManager'
import { join } from 'path'

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_SIZE = 10 * 1024 * 1024

const dataDir = process.env.DATA_DIR || 'data'
const uploadManager = createUploadManager(join(dataDir, 'tmp', 'uploads'))

export { uploadManager }

export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  const imagePart = parts?.find(p => p.name === 'image')

  if (!imagePart || !imagePart.data || !imagePart.type || !imagePart.filename) {
    throw createError({ statusCode: 400, statusMessage: 'Missing image file' })
  }

  if (!ALLOWED_TYPES.includes(imagePart.type)) {
    throw createError({ statusCode: 400, statusMessage: `Invalid file type: ${imagePart.type}. Allowed: ${ALLOWED_TYPES.join(', ')}` })
  }

  if (imagePart.data.length > MAX_SIZE) {
    throw createError({ statusCode: 400, statusMessage: 'File too large. Maximum size is 10 MB.' })
  }

  uploadManager.cleanup(24 * 60 * 60 * 1000)

  return uploadManager.save(imagePart.data, imagePart.filename, imagePart.type)
})
