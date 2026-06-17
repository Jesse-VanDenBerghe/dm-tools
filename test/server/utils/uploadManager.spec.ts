import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, existsSync, readFileSync, utimesSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { createUploadManager } from '~/server/utils/uploadManager'

describe('uploadManager', () => {
  let tempDir: string
  let manager: ReturnType<typeof createUploadManager>

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'upload-test-'))
    manager = createUploadManager(tempDir)
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  describe('save', () => {
    it('saves a file and returns id and filename', () => {
      const buffer = Buffer.from('fake-png-data')
      const result = manager.save(buffer, 'map.png', 'image/png')
      expect(result.id).toMatch(/^[a-f0-9-]+$/)
      expect(result.filename).toBe('map.png')
      expect(existsSync(join(tempDir, `${result.id}.png`))).toBe(true)
    })

    it('extracts extension from MIME type when filename has none', () => {
      const buffer = Buffer.from('fake-jpeg-data')
      const result = manager.save(buffer, 'photo', 'image/jpeg')
      expect(existsSync(join(tempDir, `${result.id}.jpeg`))).toBe(true)
    })

    it('saves a PDF file with correct extension', () => {
      const buffer = Buffer.from('fake-pdf-data')
      const result = manager.save(buffer, 'rulebook.pdf', 'application/pdf')
      expect(result.filename).toBe('rulebook.pdf')
      expect(existsSync(join(tempDir, `${result.id}.pdf`))).toBe(true)
    })

    it('saves a text file with correct extension', () => {
      const buffer = Buffer.from('some notes')
      const result = manager.save(buffer, 'notes.txt', 'text/plain')
      expect(result.filename).toBe('notes.txt')
      expect(existsSync(join(tempDir, `${result.id}.txt`))).toBe(true)
    })

    it('saves a markdown file with correct extension', () => {
      const buffer = Buffer.from('# Homebrew')
      const result = manager.save(buffer, 'homebrew.md', 'text/markdown')
      expect(result.filename).toBe('homebrew.md')
      expect(existsSync(join(tempDir, `${result.id}.md`))).toBe(true)
    })

    it('saves a CSV file with correct extension', () => {
      const buffer = Buffer.from('name,hp\nGoblin,7')
      const result = manager.save(buffer, 'encounters.csv', 'text/csv')
      expect(result.filename).toBe('encounters.csv')
      expect(existsSync(join(tempDir, `${result.id}.csv`))).toBe(true)
    })
  })

  describe('resolve', () => {
    it('returns the full path for a valid id', () => {
      const buffer = Buffer.from('data')
      const { id } = manager.save(buffer, 'test.png', 'image/png')
      const resolved = manager.resolve(id)
      expect(resolved).not.toBeNull()
      expect(resolved!.path).toBe(join(tempDir, `${id}.png`))
      expect(resolved!.mimeType).toBe('image/png')
    })

    it('returns null for a missing id', () => {
      expect(manager.resolve('nonexistent')).toBeNull()
    })

    it('resolves a PDF with correct MIME type', () => {
      const buffer = Buffer.from('pdf-data')
      const { id } = manager.save(buffer, 'doc.pdf', 'application/pdf')
      const resolved = manager.resolve(id)
      expect(resolved).not.toBeNull()
      expect(resolved!.mimeType).toBe('application/pdf')
    })
  })

  describe('cleanup', () => {
    it('removes files older than maxAge', () => {
      const buffer = Buffer.from('data')
      const { id } = manager.save(buffer, 'old.png', 'image/png')
      const filePath = join(tempDir, `${id}.png`)
      const past = new Date(Date.now() - 25 * 60 * 60 * 1000)
      utimesSync(filePath, past, past)
      manager.cleanup(24 * 60 * 60 * 1000)
      expect(existsSync(filePath)).toBe(false)
    })

    it('keeps files newer than maxAge', () => {
      const buffer = Buffer.from('data')
      const { id } = manager.save(buffer, 'new.png', 'image/png')
      manager.cleanup(24 * 60 * 60 * 1000)
      expect(existsSync(join(tempDir, `${id}.png`))).toBe(true)
    })
  })

  describe('readAsBase64', () => {
    it('returns base64 encoded file content', () => {
      const buffer = Buffer.from('hello-image')
      const { id } = manager.save(buffer, 'img.png', 'image/png')
      const result = manager.readAsBase64(id)
      expect(result).not.toBeNull()
      expect(result!.data).toBe(buffer.toString('base64'))
      expect(result!.mediaType).toBe('image/png')
    })

    it('returns null for missing file', () => {
      expect(manager.readAsBase64('missing')).toBeNull()
    })
  })
})
