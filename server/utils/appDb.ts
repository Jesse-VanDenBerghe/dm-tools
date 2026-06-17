import BetterSqlite3 from 'better-sqlite3'

export interface Campaign {
  id: number
  name: string
  slug: string
  vaultSubPath: string
  createdAt: string
}

export interface AppDatabase {
  close(): void

  getSetting(key: string): string | undefined
  setSetting(key: string, value: string): void
  deleteSetting(key: string): void

  createCampaign(input: { name: string; slug: string; vaultSubPath: string }): Campaign
  getCampaign(id: number): Campaign | undefined
  getCampaignBySlug(slug: string): Campaign | undefined
  listCampaigns(): Campaign[]
  updateCampaign(id: number, updates: Partial<Pick<Campaign, 'name' | 'vaultSubPath'>>): void
  deleteCampaign(id: number): void

  getEntityPaths(campaignId: number): Record<string, string>
  setEntityPaths(campaignId: number, paths: Record<string, string>): void
}

function mapCampaign(row: Record<string, unknown>): Campaign {
  return {
    id: row.id as number,
    name: row.name as string,
    slug: row.slug as string,
    vaultSubPath: row.vault_sub_path as string,
    createdAt: row.created_at as string,
  }
}

export function createAppDatabase(dbPath: string): AppDatabase {
  const sqlite = new BetterSqlite3(dbPath)
  sqlite.pragma('journal_mode = WAL')

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      vault_sub_path TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS campaign_entity_paths (
      campaign_id INTEGER NOT NULL,
      entity_type TEXT NOT NULL,
      dir_path TEXT NOT NULL,
      PRIMARY KEY (campaign_id, entity_type),
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
    );
  `)

  return {
    close() {
      sqlite.close()
    },

    getSetting(key) {
      const row = sqlite.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
      return row?.value
    },

    setSetting(key, value) {
      sqlite.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value)
    },

    deleteSetting(key) {
      sqlite.prepare('DELETE FROM settings WHERE key = ?').run(key)
    },

    createCampaign({ name, slug, vaultSubPath }) {
      const stmt = sqlite.prepare('INSERT INTO campaigns (name, slug, vault_sub_path) VALUES (?, ?, ?)')
      const result = stmt.run(name, slug, vaultSubPath)
      return mapCampaign(sqlite.prepare('SELECT * FROM campaigns WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getCampaign(id) {
      const row = sqlite.prepare('SELECT * FROM campaigns WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapCampaign(row) : undefined
    },

    getCampaignBySlug(slug) {
      const row = sqlite.prepare('SELECT * FROM campaigns WHERE slug = ?').get(slug) as Record<string, unknown> | undefined
      return row ? mapCampaign(row) : undefined
    },

    listCampaigns() {
      const rows = sqlite.prepare('SELECT * FROM campaigns ORDER BY created_at ASC').all() as Record<string, unknown>[]
      return rows.map(mapCampaign)
    },

    updateCampaign(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.name !== undefined) { sets.push('name = ?'); values.push(updates.name) }
      if (updates.vaultSubPath !== undefined) { sets.push('vault_sub_path = ?'); values.push(updates.vaultSubPath) }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE campaigns SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    deleteCampaign(id) {
      sqlite.prepare('DELETE FROM campaigns WHERE id = ?').run(id)
    },

    getEntityPaths(campaignId) {
      const rows = sqlite.prepare('SELECT entity_type, dir_path FROM campaign_entity_paths WHERE campaign_id = ?').all(campaignId) as Array<{ entity_type: string; dir_path: string }>
      const paths: Record<string, string> = {}
      for (const row of rows) {
        paths[row.entity_type] = row.dir_path
      }
      return paths
    },

    setEntityPaths(campaignId, paths) {
      sqlite.prepare('DELETE FROM campaign_entity_paths WHERE campaign_id = ?').run(campaignId)
      const insert = sqlite.prepare('INSERT INTO campaign_entity_paths (campaign_id, entity_type, dir_path) VALUES (?, ?, ?)')
      for (const [entityType, dirPath] of Object.entries(paths)) {
        if (dirPath.trim()) {
          insert.run(campaignId, entityType, dirPath.trim())
        }
      }
    },
  }
}
