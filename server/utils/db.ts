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

export interface Situation {
  id: number
  sessionId: number
  name: string
  description: string
  situationType: string
  triggerHint: string
  linkedEntities: string
  status: string
  sortOrder: number
}

export interface Thread {
  id: number
  sessionId: number
  description: string
  priority: string
  status: string
  createdAt: string
}

export interface SceneMeta {
  sceneSlug: string
  hook: string
  linkedEntities: string[]
}

export interface Database {
  close(): void
  ai: AiDatabase

  getSceneMeta(sceneSlug: string): SceneMeta
  upsertSceneMeta(sceneSlug: string, updates: { hook?: string; linkedEntities?: string[] }): SceneMeta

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

  addSituation(sessionId: number, input: { name: string; description?: string; situationType?: string; triggerHint?: string; linkedEntities?: string }): Situation
  getSituations(sessionId: number): Situation[]
  updateSituation(id: number, updates: Record<string, unknown>): void
  deleteSituation(id: number): void

  addThread(sessionId: number, input: { description: string; priority?: string }): Thread
  getThreads(sessionId: number): Thread[]
  updateThread(id: number, updates: Record<string, unknown>): void
}

export function createDatabase(dbPath: string): Database {
  const sqlite = new BetterSqlite3(dbPath)
  sqlite.pragma('journal_mode = WAL')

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

    CREATE TABLE IF NOT EXISTS situations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      situation_type TEXT NOT NULL DEFAULT '',
      trigger_hint TEXT NOT NULL DEFAULT '',
      linked_entities TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'prepared',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS threads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      description TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'active',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS scene_meta (
      scene_slug TEXT PRIMARY KEY,
      hook TEXT NOT NULL DEFAULT '',
      linked_entities TEXT NOT NULL DEFAULT '[]'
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

  function mapSituation(row: Record<string, unknown>): Situation {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      name: row.name as string,
      description: row.description as string,
      situationType: row.situation_type as string,
      triggerHint: row.trigger_hint as string,
      linkedEntities: row.linked_entities as string,
      status: row.status as string,
      sortOrder: row.sort_order as number,
    }
  }

  function mapThread(row: Record<string, unknown>): Thread {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      description: row.description as string,
      priority: row.priority as string,
      status: row.status as string,
      createdAt: row.created_at as string,
    }
  }

  function mapSceneMeta(row: Record<string, unknown> | undefined, slug: string): SceneMeta {
    if (!row) return { sceneSlug: slug, hook: '', linkedEntities: [] }
    return {
      sceneSlug: row.scene_slug as string,
      hook: row.hook as string,
      linkedEntities: JSON.parse(row.linked_entities as string),
    }
  }

  const db: Database = {
    close() {
      sqlite.close()
    },

    ai,

    getSceneMeta(sceneSlug) {
      const row = sqlite.prepare('SELECT * FROM scene_meta WHERE scene_slug = ?').get(sceneSlug) as Record<string, unknown> | undefined
      return mapSceneMeta(row, sceneSlug)
    },

    upsertSceneMeta(sceneSlug, updates) {
      const existing = db.getSceneMeta(sceneSlug)
      const hook = updates.hook ?? existing.hook
      const linkedEntities = updates.linkedEntities ?? existing.linkedEntities
      sqlite.prepare(
        'INSERT INTO scene_meta (scene_slug, hook, linked_entities) VALUES (?, ?, ?) ON CONFLICT(scene_slug) DO UPDATE SET hook = excluded.hook, linked_entities = excluded.linked_entities',
      ).run(sceneSlug, hook, JSON.stringify(linkedEntities))
      return db.getSceneMeta(sceneSlug)
    },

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

    addSituation(sessionId, { name, description, situationType, triggerHint, linkedEntities }) {
      const stmt = sqlite.prepare('INSERT INTO situations (session_id, name, description, situation_type, trigger_hint, linked_entities) VALUES (?, ?, ?, ?, ?, ?)')
      const result = stmt.run(sessionId, name, description ?? '', situationType ?? '', triggerHint ?? '', linkedEntities ?? '[]')
      return mapSituation(sqlite.prepare('SELECT * FROM situations WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getSituations(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM situations WHERE session_id = ? ORDER BY sort_order ASC, id ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapSituation)
    },

    updateSituation(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      for (const [key, val] of Object.entries(updates)) {
        const col = key.replace(/([A-Z])/g, '_$1').toLowerCase()
        sets.push(`${col} = ?`)
        values.push(val)
      }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE situations SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    deleteSituation(id) {
      sqlite.prepare('DELETE FROM situations WHERE id = ?').run(id)
    },

    addThread(sessionId, { description, priority }) {
      const stmt = sqlite.prepare('INSERT INTO threads (session_id, description, priority) VALUES (?, ?, ?)')
      const result = stmt.run(sessionId, description, priority ?? 'active')
      return mapThread(sqlite.prepare('SELECT * FROM threads WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getThreads(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM threads WHERE session_id = ? ORDER BY created_at ASC').all(sessionId) as Record<string, unknown>[]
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
  }

  return db
}
