import { createError, readMultipartFormData } from 'h3'
import { createUploadManager } from '~/server/utils/uploadManager'
import { join } from 'path'

const ALLOWED_TYPES = [
  'image/png', 'image/jpeg', 'image/webp', 'image/gif',
  'application/pdf',
  'text/plain', 'text/markdown', 'text/csv',
]

const dataDir = process.env.DATA_DIR || 'data'
const uploadManager = createUploadManager(join(dataDir, 'tmp', 'uploads'))

export { uploadManager }

export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  const filePart = parts?.find(p => p.name === 'file') || parts?.find(p => p.name === 'image')

  if (!filePart || !filePart.data || !filePart.type || !filePart.filename) {
    throw createError({ statusCode: 400, statusMessage: 'Missing file' })
  }

  if (!ALLOWED_TYPES.includes(filePart.type)) {
    throw createError({ statusCode: 400, statusMessage: `Invalid file type: ${filePart.type}. Allowed: ${ALLOWED_TYPES.join(', ')}` })
  }

  uploadManager.cleanup(24 * 60 * 60 * 1000)

  return uploadManager.save(filePart.data, filePart.filename, filePart.type)
})
