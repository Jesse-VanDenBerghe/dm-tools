import BetterSqlite3 from 'better-sqlite3'
import { createAiTables, type AiDatabase } from './aiDb'

export interface Session {
  id: number
  vaultSessionSlug: string
  phase: 'prep' | 'run' | 'recap'
  createdAt: string
}

export interface Combatant {
  id: number
  sessionId: number
  name: string
  initiative: number
  maxHp: number
  currentHp: number
  conditions: string
  isPlayer: boolean
}

export interface CombatState {
  sessionId: number
  round: number
  turnIndex: number
  active: boolean
}

export interface TimelineEvent {
  id: number
  sessionId: number
  eventType: string
  content: string
  entityRef: string | null
  createdAt: string
}

export interface Thread {
  id: number
  description: string
  priority: string
  status: string
  createdAt: string
  resolvedAt: string | null
  sourceSessionId: number | null
}

export interface SessionScene {
  id: number
  sessionId: number
  sceneSlug: string
  role: string
  annotation: string | null
  sortOrder: number
}

export interface ThreadScene {
  threadId: number
  sceneSlug: string
}

export interface Database {
  close(): void
  ai: AiDatabase

  createSession(input: { vaultSessionSlug: string; phase: string }): Session
  getSession(id: number): Session | undefined
  updateSessionPhase(id: number, phase: string): void
  listSessions(): Session[]

  addCombatant(sessionId: number, input: { name: string; initiative: number; maxHp: number; currentHp: number; isPlayer: boolean }): Combatant
  getCombatants(sessionId: number): Combatant[]
  updateCombatant(id: number, updates: Partial<Pick<Combatant, 'currentHp' | 'conditions' | 'initiative'>>): void
  removeCombatant(id: number): void

  startCombat(sessionId: number): void
  getCombatState(sessionId: number): CombatState | undefined
  advanceTurn(sessionId: number): void
  endCombat(sessionId: number): void

  addTimelineEvent(sessionId: number, input: { eventType: string; content: string; entityRef?: string }): TimelineEvent
  getTimelineEvents(sessionId: number): TimelineEvent[]

  createThread(input: { description: string; priority?: string; sourceSessionId?: number }): Thread
  getThread(id: number): Thread | undefined
  listThreads(status?: string): Thread[]
  updateThread(id: number, updates: Record<string, unknown>): void
  deleteThread(id: number): void

  addSessionScene(sessionId: number, input: { sceneSlug: string; role?: string; annotation?: string }): SessionScene
  getSessionScenes(sessionId: number): SessionScene[]
  updateSessionScene(sessionId: number, sceneSlug: string, updates: Record<string, unknown>): void
  removeSessionScene(sessionId: number, sceneSlug: string): void

  linkThreadScene(threadId: number, sceneSlug: string): void
  unlinkThreadScene(threadId: number, sceneSlug: string): void
  getThreadScenes(threadId: number): string[]
  getSceneThreads(sceneSlug: string): Thread[]
  setThreadScenes(threadId: number, sceneSlugs: string[]): void
}

export function createDatabase(dbPath: string): Database {
  const sqlite = new BetterSqlite3(dbPath)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vault_session_slug TEXT NOT NULL,
      phase TEXT NOT NULL DEFAULT 'prep',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS combatants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      name TEXT NOT NULL,
      initiative INTEGER NOT NULL DEFAULT 0,
      max_hp INTEGER NOT NULL DEFAULT 0,
      current_hp INTEGER NOT NULL DEFAULT 0,
      conditions TEXT NOT NULL DEFAULT '',
      is_player INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS combat_state (
      session_id INTEGER PRIMARY KEY REFERENCES sessions(id),
      round INTEGER NOT NULL DEFAULT 1,
      turn_index INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS timeline_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      event_type TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      entity_ref TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    DROP TABLE IF EXISTS situations;
    DROP TABLE IF EXISTS scene_meta;
  `)

  // Migrate old session-scoped threads table to campaign-scoped
  const threadCols = sqlite.prepare(`PRAGMA table_info(threads)`).all() as Array<{ name: string }>
  const hasOldSchema = threadCols.length > 0 && threadCols.some(c => c.name === 'session_id')
  const missingTable = threadCols.length === 0

  if (hasOldSchema) {
    sqlite.exec(`DROP TABLE IF EXISTS thread_scenes; DROP TABLE IF EXISTS threads;`)
  }

  if (hasOldSchema || missingTable) {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS threads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        description TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'active',
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        resolved_at TEXT,
        source_session_id INTEGER
      );
    `)
  }

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS session_scenes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      scene_slug TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'target',
      annotation TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(session_id, scene_slug)
    );

    CREATE TABLE IF NOT EXISTS thread_scenes (
      thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      scene_slug TEXT NOT NULL,
      PRIMARY KEY (thread_id, scene_slug)
    );
  `)

  const ai = createAiTables(sqlite)

  function mapSession(row: Record<string, unknown>): Session {
    return {
      id: row.id as number,
      vaultSessionSlug: row.vault_session_slug as string,
      phase: row.phase as Session['phase'],
      createdAt: row.created_at as string,
    }
  }

  function mapCombatant(row: Record<string, unknown>): Combatant {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      name: row.name as string,
      initiative: row.initiative as number,
      maxHp: row.max_hp as number,
      currentHp: row.current_hp as number,
      conditions: row.conditions as string,
      isPlayer: Boolean(row.is_player),
    }
  }

  function mapTimelineEvent(row: Record<string, unknown>): TimelineEvent {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      eventType: row.event_type as string,
      content: row.content as string,
      entityRef: (row.entity_ref as string) || null,
      createdAt: row.created_at as string,
    }
  }

  function mapThread(row: Record<string, unknown>): Thread {
    return {
      id: row.id as number,
      description: row.description as string,
      priority: row.priority as string,
      status: row.status as string,
      createdAt: row.created_at as string,
      resolvedAt: (row.resolved_at as string) ?? null,
      sourceSessionId: (row.source_session_id as number) ?? null,
    }
  }

  function mapSessionScene(row: Record<string, unknown>): SessionScene {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      sceneSlug: row.scene_slug as string,
      role: row.role as string,
      annotation: (row.annotation as string) ?? null,
      sortOrder: row.sort_order as number,
    }
  }

  const db: Database = {
    close() {
      sqlite.close()
    },

    ai,

    createSession({ vaultSessionSlug, phase }) {
      const stmt = sqlite.prepare('INSERT INTO sessions (vault_session_slug, phase) VALUES (?, ?)')
      const result = stmt.run(vaultSessionSlug, phase)
      return mapSession(sqlite.prepare('SELECT * FROM sessions WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getSession(id) {
      const row = sqlite.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapSession(row) : undefined
    },

    updateSessionPhase(id, phase) {
      sqlite.prepare('UPDATE sessions SET phase = ? WHERE id = ?').run(phase, id)
    },

    listSessions() {
      const rows = sqlite.prepare('SELECT * FROM sessions ORDER BY created_at DESC').all() as Record<string, unknown>[]
      return rows.map(mapSession)
    },

    addCombatant(sessionId, { name, initiative, maxHp, currentHp, isPlayer }) {
      const stmt = sqlite.prepare('INSERT INTO combatants (session_id, name, initiative, max_hp, current_hp, is_player) VALUES (?, ?, ?, ?, ?, ?)')
      const result = stmt.run(sessionId, name, initiative, maxHp, currentHp, isPlayer ? 1 : 0)
      return mapCombatant(sqlite.prepare('SELECT * FROM combatants WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getCombatants(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM combatants WHERE session_id = ? ORDER BY initiative DESC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapCombatant)
    },

    updateCombatant(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.currentHp !== undefined) { sets.push('current_hp = ?'); values.push(updates.currentHp) }
      if (updates.conditions !== undefined) { sets.push('conditions = ?'); values.push(updates.conditions) }
      if (updates.initiative !== undefined) { sets.push('initiative = ?'); values.push(updates.initiative) }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE combatants SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    removeCombatant(id) {
      sqlite.prepare('DELETE FROM combatants WHERE id = ?').run(id)
    },

    startCombat(sessionId) {
      sqlite.prepare('INSERT OR REPLACE INTO combat_state (session_id, round, turn_index, active) VALUES (?, 1, 0, 1)').run(sessionId)
    },

    getCombatState(sessionId) {
      const row = sqlite.prepare('SELECT * FROM combat_state WHERE session_id = ?').get(sessionId) as Record<string, unknown> | undefined
      if (!row) return undefined
      return {
        sessionId: row.session_id as number,
        round: row.round as number,
        turnIndex: row.turn_index as number,
        active: Boolean(row.active),
      }
    },

    advanceTurn(sessionId) {
      const state = db.getCombatState(sessionId)
      if (!state || !state.active) return
      const combatants = db.getCombatants(sessionId)
      if (combatants.length === 0) return

      let nextIndex = state.turnIndex + 1
      let nextRound = state.round
      if (nextIndex >= combatants.length) {
        nextIndex = 0
        nextRound++
      }
      sqlite.prepare('UPDATE combat_state SET turn_index = ?, round = ? WHERE session_id = ?').run(nextIndex, nextRound, sessionId)
    },

    endCombat(sessionId) {
      sqlite.prepare('UPDATE combat_state SET active = 0 WHERE session_id = ?').run(sessionId)
    },

    addTimelineEvent(sessionId, { eventType, content, entityRef }) {
      const stmt = sqlite.prepare('INSERT INTO timeline_events (session_id, event_type, content, entity_ref) VALUES (?, ?, ?, ?)')
      const result = stmt.run(sessionId, eventType, content, entityRef ?? null)
      return mapTimelineEvent(sqlite.prepare('SELECT * FROM timeline_events WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getTimelineEvents(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM timeline_events WHERE session_id = ? ORDER BY created_at ASC, id ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapTimelineEvent)
    },

    createThread({ description, priority, sourceSessionId }) {
      const stmt = sqlite.prepare('INSERT INTO threads (description, priority, source_session_id) VALUES (?, ?, ?)')
      const result = stmt.run(description, priority ?? 'active', sourceSessionId ?? null)
      return mapThread(sqlite.prepare('SELECT * FROM threads WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getThread(id) {
      const row = sqlite.prepare('SELECT * FROM threads WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapThread(row) : undefined
    },

    listThreads(status?) {
      if (status !== undefined) {
        const rows = sqlite.prepare('SELECT * FROM threads WHERE status = ? ORDER BY created_at ASC').all(status) as Record<string, unknown>[]
        return rows.map(mapThread)
      }
      const rows = sqlite.prepare('SELECT * FROM threads ORDER BY created_at ASC').all() as Record<string, unknown>[]
      return rows.map(mapThread)
    },

    updateThread(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      for (const [key, val] of Object.entries(updates)) {
        const col = key.replace(/([A-Z])/g, '_$1').toLowerCase()
        sets.push(`${col} = ?`)
        values.push(val)
      }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE threads SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    deleteThread(id) {
      sqlite.prepare('DELETE FROM threads WHERE id = ?').run(id)
    },

    addSessionScene(sessionId, { sceneSlug, role, annotation }) {
      const stmt = sqlite.prepare('INSERT INTO session_scenes (session_id, scene_slug, role, annotation) VALUES (?, ?, ?, ?)')
      const result = stmt.run(sessionId, sceneSlug, role ?? 'target', annotation ?? null)
      return mapSessionScene(sqlite.prepare('SELECT * FROM session_scenes WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getSessionScenes(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM session_scenes WHERE session_id = ? ORDER BY sort_order ASC, id ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapSessionScene)
    },

    updateSessionScene(sessionId, sceneSlug, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      for (const [key, val] of Object.entries(updates)) {
        const col = key.replace(/([A-Z])/g, '_$1').toLowerCase()
        sets.push(`${col} = ?`)
        values.push(val)
      }
      if (sets.length === 0) return
      values.push(sessionId, sceneSlug)
      sqlite.prepare(`UPDATE session_scenes SET ${sets.join(', ')} WHERE session_id = ? AND scene_slug = ?`).run(...values)
    },

    removeSessionScene(sessionId, sceneSlug) {
      sqlite.prepare('DELETE FROM session_scenes WHERE session_id = ? AND scene_slug = ?').run(sessionId, sceneSlug)
    },

    linkThreadScene(threadId, sceneSlug) {
      sqlite.prepare('INSERT OR IGNORE INTO thread_scenes (thread_id, scene_slug) VALUES (?, ?)').run(threadId, sceneSlug)
    },

    unlinkThreadScene(threadId, sceneSlug) {
      sqlite.prepare('DELETE FROM thread_scenes WHERE thread_id = ? AND scene_slug = ?').run(threadId, sceneSlug)
    },

    getThreadScenes(threadId) {
      const rows = sqlite.prepare('SELECT scene_slug FROM thread_scenes WHERE thread_id = ?').all(threadId) as Record<string, unknown>[]
      return rows.map(r => r.scene_slug as string)
    },

    getSceneThreads(sceneSlug) {
      const rows = sqlite.prepare('SELECT t.* FROM threads t JOIN thread_scenes ts ON t.id = ts.thread_id WHERE ts.scene_slug = ?').all(sceneSlug) as Record<string, unknown>[]
      return rows.map(mapThread)
    },

    setThreadScenes(threadId, sceneSlugs) {
      const deleteStmt = sqlite.prepare('DELETE FROM thread_scenes WHERE thread_id = ?')
      const insertStmt = sqlite.prepare('INSERT INTO thread_scenes (thread_id, scene_slug) VALUES (?, ?)')
      const run = sqlite.transaction(() => {
        deleteStmt.run(threadId)
        for (const slug of sceneSlugs) {
          insertStmt.run(threadId, slug)
        }
      })
      run()
    },
  }

  return db
}
