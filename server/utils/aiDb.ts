// server/utils/aiDb.ts
import type BetterSqlite3 from 'better-sqlite3'

export interface AiConversation {
  id: number
  cliSessionId: string
  label: string
  createdAt: string
  lastUsedAt: string
}

export interface AiProposal {
  id: number
  conversationId: number | null
  entityType: string
  slug: string
  changes: string
  reasoning: string
  status: 'pending' | 'accepted' | 'partial' | 'rejected'
  resolvedChanges: string | null
  createdAt: string
  resolvedAt: string | null
  attachImage: string | null  // JSON string of {sourceId, filename} or null
}

export interface AiDatabase {
  createConversation(input: { cliSessionId: string; label: string }): AiConversation
  getConversation(id: number): AiConversation | undefined
  listConversations(): AiConversation[]
  updateConversation(id: number, updates: Partial<Pick<AiConversation, 'label' | 'cliSessionId'>>): void
  touchConversation(id: number): void
  deleteConversation(id: number): void

  createProposal(input: { conversationId: number | null; entityType: string; slug: string; changes: string; reasoning: string; attachImage?: string }): AiProposal
  getProposal(id: number): AiProposal | undefined
  listProposals(filters?: { status?: string; conversationId?: number }): AiProposal[]
  resolveProposal(id: number, status: 'accepted' | 'partial' | 'rejected', resolvedChanges: string): void
}

function mapConversation(row: Record<string, unknown>): AiConversation {
  return {
    id: row.id as number,
    cliSessionId: row.cli_session_id as string,
    label: row.label as string,
    createdAt: row.created_at as string,
    lastUsedAt: row.last_used_at as string,
  }
}

function mapProposal(row: Record<string, unknown>): AiProposal {
  return {
    id: row.id as number,
    conversationId: row.conversation_id as number,
    entityType: row.entity_type as string,
    slug: row.slug as string,
    changes: row.changes as string,
    reasoning: row.reasoning as string,
    status: row.status as AiProposal['status'],
    resolvedChanges: (row.resolved_changes as string) || null,
    createdAt: row.created_at as string,
    resolvedAt: (row.resolved_at as string) || null,
    attachImage: (row.attach_image as string) || null,
  }
}

export function createAiTables(sqlite: BetterSqlite3.Database): AiDatabase {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS ai_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cli_session_id TEXT NOT NULL,
      label TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_used_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_proposals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER REFERENCES ai_conversations(id),
      entity_type TEXT NOT NULL,
      slug TEXT NOT NULL,
      changes TEXT NOT NULL,
      reasoning TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      resolved_changes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT,
      attach_image TEXT
    );
  `)

  // Migration: add attach_image column if missing (table predates this column)
  const columns = sqlite.prepare("PRAGMA table_info(ai_proposals)").all() as { name: string }[]
  if (!columns.some(c => c.name === 'attach_image')) {
    sqlite.exec("ALTER TABLE ai_proposals ADD COLUMN attach_image TEXT")
  }

  return {
    createConversation({ cliSessionId, label }) {
      const stmt = sqlite.prepare('INSERT INTO ai_conversations (cli_session_id, label) VALUES (?, ?)')
      const result = stmt.run(cliSessionId, label)
      return mapConversation(sqlite.prepare('SELECT * FROM ai_conversations WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getConversation(id) {
      const row = sqlite.prepare('SELECT * FROM ai_conversations WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapConversation(row) : undefined
    },

    listConversations() {
      const rows = sqlite.prepare('SELECT * FROM ai_conversations ORDER BY last_used_at DESC').all() as Record<string, unknown>[]
      return rows.map(mapConversation)
    },

    updateConversation(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.label !== undefined) { sets.push('label = ?'); values.push(updates.label) }
      if (updates.cliSessionId !== undefined) { sets.push('cli_session_id = ?'); values.push(updates.cliSessionId) }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE ai_conversations SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    touchConversation(id) {
      sqlite.prepare("UPDATE ai_conversations SET last_used_at = datetime('now') WHERE id = ?").run(id)
    },

    deleteConversation(id) {
      sqlite.prepare('DELETE FROM ai_proposals WHERE conversation_id = ?').run(id)
      sqlite.prepare('DELETE FROM ai_conversations WHERE id = ?').run(id)
    },

    createProposal({ conversationId, entityType, slug, changes, reasoning, attachImage }) {
      const stmt = sqlite.prepare('INSERT INTO ai_proposals (conversation_id, entity_type, slug, changes, reasoning, attach_image) VALUES (?, ?, ?, ?, ?, ?)')
      const result = stmt.run(conversationId, entityType, slug, changes, reasoning, attachImage ?? null)
      return mapProposal(sqlite.prepare('SELECT * FROM ai_proposals WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getProposal(id) {
      const row = sqlite.prepare('SELECT * FROM ai_proposals WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapProposal(row) : undefined
    },

    listProposals(filters) {
      let sql = 'SELECT * FROM ai_proposals'
      const conditions: string[] = []
      const values: unknown[] = []
      if (filters?.status) { conditions.push('status = ?'); values.push(filters.status) }
      if (filters?.conversationId) { conditions.push('conversation_id = ?'); values.push(filters.conversationId) }
      if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ')
      sql += ' ORDER BY created_at DESC'
      const rows = sqlite.prepare(sql).all(...values) as Record<string, unknown>[]
      return rows.map(mapProposal)
    },

    resolveProposal(id, status, resolvedChanges) {
      sqlite.prepare("UPDATE ai_proposals SET status = ?, resolved_changes = ?, resolved_at = datetime('now') WHERE id = ?").run(status, resolvedChanges, id)
    },
  }
}
