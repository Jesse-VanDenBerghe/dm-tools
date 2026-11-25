import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { createDatabase, type Database } from './db'
import { tableEvents } from './tableEvents'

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
  const raw = createDatabase(dbPath)
  // shortcut: any write-looking method pings the player view (noisy but cheap); narrow to an allow-list if it gets chatty.
  const db = new Proxy(raw, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver)
      if (typeof value !== 'function' || typeof prop !== 'string' || !/^(add|update|tick|reset|delete|create|sync|ensure|start|end|set|clear)/.test(prop)) return value
      return (...args: unknown[]) => {
        const result = value.apply(target, args)
        tableEvents.emit(slug)
        return result
      }
    },
  })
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
