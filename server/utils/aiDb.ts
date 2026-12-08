// server/utils/aiDb.ts
import type BetterSqlite3 from 'better-sqlite3'
import type { AiProvider } from './cliManager'
import type { HistoryMessage } from './cliHistory'
import type { BeatChangePayload } from '../../utils/beatChange'

export interface AiConversation {
  id: number
  cliSessionId: string
  label: string
  provider: AiProvider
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

export interface AiMessageInput {
  conversationId: number
  role: 'user' | 'assistant' | 'tool' | 'proposal' | 'beat_change'
  content: string
  tool?: string
  args?: Record<string, unknown>
  proposalId?: number
  timestamp?: string
}

export interface AiDatabase {
  createConversation(input: { cliSessionId: string; label: string; provider?: AiProvider }): AiConversation
  getConversation(id: number): AiConversation | undefined
  listConversations(): AiConversation[]
  updateConversation(id: number, updates: Partial<Pick<AiConversation, 'label' | 'cliSessionId' | 'provider'>>): void
  touchConversation(id: number): void
  deleteConversation(id: number): void

  addMessage(input: AiMessageInput): void
  listMessages(conversationId: number): HistoryMessage[]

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
    provider: row.provider === 'agy' || row.provider === 'gemini' ? 'agy' : 'claude',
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

function mapMessage(row: Record<string, unknown>): HistoryMessage {
  let args: Record<string, unknown> | undefined
  if (typeof row.args === 'string' && row.args) {
    try {
      args = JSON.parse(row.args) as Record<string, unknown>
    } catch {
      args = undefined
    }
  }
  return {
    role: row.role as HistoryMessage['role'],
    content: (row.content as string) ?? '',
    ...(typeof row.tool === 'string' && row.tool ? { tool: row.tool } : {}),
    ...(args ? { args } : {}),
    ...(row.role === 'beat_change' && args ? { beatChange: args as unknown as BeatChangePayload } : {}),
    ...(typeof row.proposal_id === 'number' ? { proposalId: row.proposal_id } : {}),
    ...(typeof row.timestamp === 'string' ? { timestamp: row.timestamp } : {}),
  }
}

export function createAiTables(sqlite: BetterSqlite3.Database): AiDatabase {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS ai_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cli_session_id TEXT NOT NULL,
      label TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'claude',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_used_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      tool TEXT,
      args TEXT,
      proposal_id INTEGER,
      timestamp TEXT NOT NULL DEFAULT (datetime('now'))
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

  // Migration: add provider column if missing (table predates multi-provider support)
  const convoColumns = sqlite.prepare("PRAGMA table_info(ai_conversations)").all() as { name: string }[]
  if (!convoColumns.some(c => c.name === 'provider')) {
    sqlite.exec("ALTER TABLE ai_conversations ADD COLUMN provider TEXT NOT NULL DEFAULT 'claude'")
  }

  return {
    createConversation({ cliSessionId, label, provider = 'claude' }) {
      const stmt = sqlite.prepare('INSERT INTO ai_conversations (cli_session_id, label, provider) VALUES (?, ?, ?)')
      const result = stmt.run(cliSessionId, label, provider)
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
      if (updates.provider !== undefined) { sets.push('provider = ?'); values.push(updates.provider) }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE ai_conversations SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    touchConversation(id) {
      sqlite.prepare("UPDATE ai_conversations SET last_used_at = datetime('now') WHERE id = ?").run(id)
    },

    deleteConversation(id) {
      sqlite.prepare('DELETE FROM ai_messages WHERE conversation_id = ?').run(id)
      sqlite.prepare('DELETE FROM ai_proposals WHERE conversation_id = ?').run(id)
      sqlite.prepare('DELETE FROM ai_conversations WHERE id = ?').run(id)
    },

    addMessage({ conversationId, role, content, tool, args, proposalId, timestamp }) {
      const argsJson = args ? JSON.stringify(args) : null
      if (timestamp) {
        sqlite.prepare(
          'INSERT INTO ai_messages (conversation_id, role, content, tool, args, proposal_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(conversationId, role, content, tool ?? null, argsJson, proposalId ?? null, timestamp)
      } else {
        sqlite.prepare(
          'INSERT INTO ai_messages (conversation_id, role, content, tool, args, proposal_id) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(conversationId, role, content, tool ?? null, argsJson, proposalId ?? null)
      }
    },

    listMessages(conversationId) {
      const rows = sqlite.prepare('SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY id ASC').all(conversationId) as Record<string, unknown>[]
      return rows.map(mapMessage)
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
