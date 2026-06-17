import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'fs'
import { extname, join } from 'path'

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpeg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/markdown': '.md',
  'text/csv': '.csv',
}

const EXT_TO_MIME: Record<string, string> = Object.fromEntries(
  Object.entries(MIME_TO_EXT).map(([mime, ext]) => [ext, mime]),
)

export function createUploadManager(uploadDir: string) {
  if (!existsSync(uploadDir)) {
    mkdirSync(uploadDir, { recursive: true })
  }

  function save(buffer: Buffer, originalFilename: string, mimeType: string): { id: string; filename: string } {
    const id = randomUUID()
    const ext = extname(originalFilename) || MIME_TO_EXT[mimeType] || '.bin'
    writeFileSync(join(uploadDir, `${id}${ext}`), buffer)
    return { id, filename: originalFilename }
  }

  function resolve(id: string): { path: string; mimeType: string } | null {
    const files = readdirSync(uploadDir)
    const match = files.find(f => f.startsWith(id))
    if (!match) return null
    const ext = extname(match)
    return { path: join(uploadDir, match), mimeType: EXT_TO_MIME[ext] || 'application/octet-stream' }
  }

  function readAsBase64(id: string): { data: string; mediaType: string } | null {
    const resolved = resolve(id)
    if (!resolved) return null
    const data = readFileSync(resolved.path).toString('base64')
    return { data, mediaType: resolved.mimeType }
  }

  function cleanup(maxAgeMs: number): void {
    const now = Date.now()
    for (const file of readdirSync(uploadDir)) {
      const filePath = join(uploadDir, file)
      const stat = statSync(filePath)
      if (now - stat.mtimeMs > maxAgeMs) {
        unlinkSync(filePath)
      }
    }
  }

  return { save, resolve, readAsBase64, cleanup }
}
