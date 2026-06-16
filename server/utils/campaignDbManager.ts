import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { createDatabase, type Database } from './db'

const dataDir = process.env.DATA_DIR || join(process.cwd(), 'data')
const connections = new Map<string, Database>()

function ensureDataDir() {
  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true })
  }
}

export function getCampaignDb(slug: string): Database {
  const cached = connections.get(slug)
  if (cached) return cached

  ensureDataDir()
  const dbPath = join(dataDir, `${slug}.db`)
  const db = createDatabase(dbPath)
  connections.set(slug, db)
  return db
}

export function closeCampaignDb(slug: string): void {
  const db = connections.get(slug)
  if (db) {
    db.close()
    connections.delete(slug)
  }
}

export function closeAll(): void {
  for (const [slug, db] of connections) {
    db.close()
    connections.delete(slug)
  }
}
