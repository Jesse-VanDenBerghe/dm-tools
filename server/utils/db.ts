import BetterSqlite3 from 'better-sqlite3'
import { createAiTables, type AiDatabase } from './aiDb'

export interface Session {
  id: number
  vaultSessionSlug: string
  phase: 'prep' | 'ready' | 'run' | 'recap' | 'finished'
  activeSceneSlug: string | null
  sortOrder: number
  sessionNumber: number | null
  runStartedAt: string | null
  title: string | null
  createdAt: string
}

export interface SessionRecap {
  sessionId: number
  playerRecap: string | null
  stateSnapshot: string | null
  currentStep: string
}

export interface Combatant {
  id: number
  sessionId: number
  name: string
  maxHp: number
  currentHp: number
  maxStress: number
  currentStress: number
  armorSlots: number
  armorSlotsUsed: number
  conditions: string
  isPlayer: boolean
  evasion: number
  thresholdMajor: number
  thresholdSevere: number
  pcSlug: string | null
}

export interface CombatState {
  sessionId: number
  round: number
  turnIndex: number
  fear: number
  hope: number
  active: boolean
}

export interface TimelineEvent {
  id: number
  sessionId: number
  eventType: string
  content: string
  editedContent: string | null
  deleted: boolean
  entityRef: string | null
  beatId: number | null
  createdAt: string
}

export interface TimelineEventEntity {
  eventId: number
  entityType: string
  entitySlug: string
}

export interface SceneBeat {
  id: number
  sceneSlug: string
  description: string
  anchorHeader: string | null
  sortOrder: number
  createdAt: string
}

export interface SceneBeatOutcome {
  id: number
  beatId: number
  description: string
  sortOrder: number
}

export interface SceneOutcome {
  id: number
  sceneSlug: string
  title: string
  description: string | null
  sortOrder: number
}

export interface SessionBeatUsage {
  sessionId: number
  beatId: number
  outcomeId: number | null
  customOutcome: string | null
  usedAt: string
}

export interface SessionFlowBlock {
  id: number
  sessionId: number
  blockType: 'scene' | 'note' | 'backup'
  sceneSlug: string | null
  content: string | null
  sortOrder: number
}

export interface Thread {
  id: number
  title: string
  description: string | null
  priority: string
  status: string
  createdAt: string
  concludedAt: string | null
  sourceSessionId: number | null
}

export interface ThreadDevelopment {
  id: number
  threadId: number
  sessionId: number
  content: string
  createdAt: string
}

export interface ThreadEntity {
  threadId: number
  entityType: string
  entitySlug: string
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

  createSession(input?: { vaultSessionSlug?: string; phase?: string }): Session
  getSession(id: number): Session | undefined
  updateSessionPhase(id: number, phase: string): void
  startSession(id: number): Session
  reorderSessions(orderedIds: number[]): void
  updateSessionTitle(id: number, title: string | null): void
  updateVaultSlug(id: number, slug: string): void
  listSessions(): Session[]

  addCombatant(sessionId: number, input: { name: string; maxHp: number; currentHp: number; maxStress?: number; currentStress?: number; armorSlots?: number; armorSlotsUsed?: number; isPlayer: boolean; evasion?: number; thresholdMajor?: number; thresholdSevere?: number; pcSlug?: string }): Combatant
  getCombatants(sessionId: number): Combatant[]
  updateCombatant(id: number, updates: Partial<Pick<Combatant, 'currentHp' | 'currentStress' | 'armorSlotsUsed' | 'conditions'>>): void
  removeCombatant(id: number): void
  syncPcCombatant(pcSlug: string, data: { maxHp?: number; maxStress?: number; armorSlots?: number; evasion?: number; thresholdMajor?: number; thresholdSevere?: number }): Combatant | null

  ensureCombatState(sessionId: number): void
  startCombat(sessionId: number): void
  getCombatState(sessionId: number): CombatState | undefined
  updateFearHope(sessionId: number, updates: { fear?: number; hope?: number; round?: number }): void
  advanceTurn(sessionId: number): void
  endCombat(sessionId: number): void

  addTimelineEvent(sessionId: number, input: { eventType: string; content: string; entityRef?: string; beatId?: number }): TimelineEvent
  getTimelineEvents(sessionId: number): TimelineEvent[]
  getTimelineEvent(id: number): TimelineEvent | undefined
  deleteTimelineEvent(id: number): void
  updateTimelineEvent(id: number, updates: { editedContent?: string | null; deleted?: boolean }): void
  getTimelineEventEntities(eventId: number): TimelineEventEntity[]
  setTimelineEventEntities(eventId: number, entities: { entityType: string; entitySlug: string }[]): void

  createThread(input: { title: string; description?: string; priority?: string; sourceSessionId?: number }): Thread
  getThread(id: number): Thread | undefined
  listThreads(status?: string): Thread[]
  updateThread(id: number, updates: Record<string, unknown>): void
  deleteThread(id: number): void

  addThreadDevelopment(threadId: number, sessionId: number, content: string): ThreadDevelopment
  getThreadDevelopments(threadId: number): ThreadDevelopment[]
  deleteThreadDevelopment(id: number): void

  setThreadEntities(threadId: number, entities: { entityType: string; entitySlug: string }[]): void
  getThreadEntities(threadId: number): ThreadEntity[]

  addSessionScene(sessionId: number, input: { sceneSlug: string; role?: string; annotation?: string }): SessionScene
  getSessionScenes(sessionId: number): SessionScene[]
  updateSessionScene(sessionId: number, sceneSlug: string, updates: Record<string, unknown>): void
  removeSessionScene(sessionId: number, sceneSlug: string): void

  linkThreadScene(threadId: number, sceneSlug: string): void
  unlinkThreadScene(threadId: number, sceneSlug: string): void
  getThreadScenes(threadId: number): string[]
  getSceneThreads(sceneSlug: string): Thread[]
  setThreadScenes(threadId: number, sceneSlugs: string[]): void

  createSceneBeat(input: { sceneSlug: string; description: string; anchorHeader: string | null; sortOrder: number }): SceneBeat
  getSceneBeats(sceneSlug: string): SceneBeat[]
  updateSceneBeat(id: number, updates: Record<string, unknown>): void
  deleteSceneBeat(id: number): void

  createBeatOutcome(input: { beatId: number; description: string; sortOrder: number }): SceneBeatOutcome
  getBeatOutcomes(beatId: number): SceneBeatOutcome[]
  updateBeatOutcome(id: number, updates: Record<string, unknown>): void
  deleteBeatOutcome(id: number): void

  createSceneOutcome(input: { sceneSlug: string; title: string; description?: string; sortOrder: number }): SceneOutcome
  getSceneOutcomes(sceneSlug: string): SceneOutcome[]
  updateSceneOutcome(id: number, updates: Record<string, unknown>): void
  deleteSceneOutcome(id: number): void

  markBeatUsed(sessionId: number, input: { beatId: number; outcomeId?: number; customOutcome?: string }): SessionBeatUsage
  deleteBeatUsage(sessionId: number, beatId: number): void
  getBeatUsage(sessionId: number): SessionBeatUsage[]

  createFlowBlock(sessionId: number, input: { blockType: string; sceneSlug?: string; content?: string; sortOrder: number }): SessionFlowBlock
  getFlowBlocks(sessionId: number): SessionFlowBlock[]
  updateFlowBlock(id: number, updates: Record<string, unknown>): void
  deleteFlowBlock(id: number): void
  reorderFlowBlocks(sessionId: number, orderedIds: number[]): void

  getActiveSceneSlug(sessionId: number): string | null
  setActiveSceneSlug(sessionId: number, slug: string | null): void

  getSessionRecap(sessionId: number): SessionRecap | undefined
  upsertSessionRecap(sessionId: number, updates: { playerRecap?: string; stateSnapshot?: string; currentStep?: string }): void
  finishSession(sessionId: number): void
}

function buildUpdateClause(updates: Record<string, unknown>): { sets: string[]; values: unknown[] } {
  const sets: string[] = []
  const values: unknown[] = []
  for (const [key, val] of Object.entries(updates)) {
    const col = key.replace(/([A-Z])/g, '_$1').toLowerCase()
    sets.push(`${col} = ?`)
    values.push(val)
  }
  return { sets, values }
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

    CREATE TABLE IF NOT EXISTS timeline_event_entities (
      event_id INTEGER NOT NULL REFERENCES timeline_events(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_slug TEXT NOT NULL,
      PRIMARY KEY (event_id, entity_type, entity_slug)
    );

    DROP TABLE IF EXISTS situations;
    DROP TABLE IF EXISTS scene_meta;
  `)

  // Daggerheart combat columns
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN max_stress INTEGER NOT NULL DEFAULT 0') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN current_stress INTEGER NOT NULL DEFAULT 0') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN armor_slots INTEGER NOT NULL DEFAULT 0') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN armor_slots_used INTEGER NOT NULL DEFAULT 0') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN evasion INTEGER NOT NULL DEFAULT 0') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN threshold_major INTEGER NOT NULL DEFAULT 0') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN threshold_severe INTEGER NOT NULL DEFAULT 0') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN pc_slug TEXT') } catch {}

  try { sqlite.exec('ALTER TABLE combat_state ADD COLUMN fear INTEGER NOT NULL DEFAULT 0') } catch {}
  try { sqlite.exec('ALTER TABLE combat_state ADD COLUMN hope INTEGER NOT NULL DEFAULT 0') } catch {}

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
        title TEXT NOT NULL,
        description TEXT,
        priority TEXT NOT NULL DEFAULT 'active',
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        concluded_at TEXT,
        source_session_id INTEGER
      );
    `)
  }

  // Migrate threads from description/open-resolved model to title/storyline model
  const freshThreadCols = sqlite.prepare('PRAGMA table_info(threads)').all() as Array<{ name: string }>
  if (freshThreadCols.length > 0 && freshThreadCols.some(c => c.name === 'description') && !freshThreadCols.some(c => c.name === 'title')) {
    sqlite.exec('ALTER TABLE threads RENAME COLUMN description TO title')
    sqlite.exec('ALTER TABLE threads ADD COLUMN description TEXT')
    sqlite.exec(`UPDATE threads SET status = 'active' WHERE status = 'open'`)
    sqlite.exec(`UPDATE threads SET status = 'concluded' WHERE status = 'resolved'`)
    if (freshThreadCols.some(c => c.name === 'resolved_at')) {
      sqlite.exec('ALTER TABLE threads RENAME COLUMN resolved_at TO concluded_at')
    }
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

    CREATE TABLE IF NOT EXISTS thread_developments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS thread_entities (
      thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_slug TEXT NOT NULL,
      PRIMARY KEY (thread_id, entity_type, entity_slug)
    );
  `)

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS scene_beats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scene_slug TEXT NOT NULL,
      description TEXT NOT NULL,
      anchor_header TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS scene_beat_entities (
      beat_id INTEGER NOT NULL REFERENCES scene_beats(id) ON DELETE CASCADE,
      entity_ref TEXT NOT NULL,
      PRIMARY KEY (beat_id, entity_ref)
    );

    CREATE TABLE IF NOT EXISTS scene_beat_outcomes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      beat_id INTEGER NOT NULL REFERENCES scene_beats(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS scene_outcomes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scene_slug TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS session_beat_usage (
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      beat_id INTEGER NOT NULL REFERENCES scene_beats(id) ON DELETE CASCADE,
      outcome_id INTEGER,
      custom_outcome TEXT,
      used_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (session_id, beat_id)
    );

    CREATE TABLE IF NOT EXISTS session_flow_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      block_type TEXT NOT NULL,
      scene_slug TEXT,
      content TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS session_recap (
      session_id INTEGER PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
      player_recap TEXT,
      state_snapshot TEXT,
      current_step TEXT NOT NULL DEFAULT 'timeline'
    );
  `)

  const combatStateCols = sqlite.prepare('PRAGMA table_info(combat_state)').all() as Array<{ name: string }>
  if (!combatStateCols.some(c => c.name === 'fear')) {
    sqlite.exec('ALTER TABLE combat_state ADD COLUMN fear INTEGER NOT NULL DEFAULT 0')
  }
  if (!combatStateCols.some(c => c.name === 'hope')) {
    sqlite.exec('ALTER TABLE combat_state ADD COLUMN hope INTEGER NOT NULL DEFAULT 0')
  }

  const sessionCols = sqlite.prepare('PRAGMA table_info(sessions)').all() as Array<{ name: string }>
  if (!sessionCols.some(c => c.name === 'active_scene_slug')) {
    sqlite.exec('ALTER TABLE sessions ADD COLUMN active_scene_slug TEXT')
  }
  if (!sessionCols.some(c => c.name === 'sort_order')) {
    sqlite.exec('ALTER TABLE sessions ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0')
  }
  if (!sessionCols.some(c => c.name === 'session_number')) {
    sqlite.exec('ALTER TABLE sessions ADD COLUMN session_number INTEGER')
  }
  if (!sessionCols.some(c => c.name === 'run_started_at')) {
    sqlite.exec('ALTER TABLE sessions ADD COLUMN run_started_at TEXT')
  }
  if (!sessionCols.some(c => c.name === 'title')) {
    sqlite.exec('ALTER TABLE sessions ADD COLUMN title TEXT')
  }

  const timelineCols = sqlite.prepare('PRAGMA table_info(timeline_events)').all() as Array<{ name: string }>
  if (!timelineCols.some(c => c.name === 'beat_id')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN beat_id INTEGER')
  }
  if (!timelineCols.some(c => c.name === 'edited_content')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN edited_content TEXT')
  }
  if (!timelineCols.some(c => c.name === 'deleted')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0')
  }

  const ai = createAiTables(sqlite)

  function mapSession(row: Record<string, unknown>): Session {
    return {
      id: row.id as number,
      vaultSessionSlug: row.vault_session_slug as string,
      phase: row.phase as Session['phase'],
      activeSceneSlug: (row.active_scene_slug as string) ?? null,
      sortOrder: (row.sort_order as number) ?? 0,
      sessionNumber: (row.session_number as number) ?? null,
      runStartedAt: (row.run_started_at as string) ?? null,
      title: (row.title as string) ?? null,
      createdAt: row.created_at as string,
    }
  }

  function mapCombatant(row: Record<string, unknown>): Combatant {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      name: row.name as string,
      maxHp: row.max_hp as number,
      currentHp: row.current_hp as number,
      maxStress: row.max_stress as number,
      currentStress: row.current_stress as number,
      armorSlots: row.armor_slots as number,
      armorSlotsUsed: row.armor_slots_used as number,
      conditions: row.conditions as string,
      isPlayer: Boolean(row.is_player),
      evasion: (row.evasion as number) ?? 0,
      thresholdMajor: (row.threshold_major as number) ?? 0,
      thresholdSevere: (row.threshold_severe as number) ?? 0,
      pcSlug: (row.pc_slug as string) ?? null,
    }
  }

  function mapTimelineEvent(row: Record<string, unknown>): TimelineEvent {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      eventType: row.event_type as string,
      content: row.content as string,
      editedContent: (row.edited_content as string) ?? null,
      deleted: (row.deleted as number) === 1,
      entityRef: (row.entity_ref as string) || null,
      beatId: (row.beat_id as number) ?? null,
      createdAt: row.created_at as string,
    }
  }

  function mapTimelineEventEntity(row: Record<string, unknown>): TimelineEventEntity {
    return {
      eventId: row.event_id as number,
      entityType: row.entity_type as string,
      entitySlug: row.entity_slug as string,
    }
  }

  function mapThread(row: Record<string, unknown>): Thread {
    return {
      id: row.id as number,
      title: row.title as string,
      description: (row.description as string) ?? null,
      priority: row.priority as string,
      status: row.status as string,
      createdAt: row.created_at as string,
      concludedAt: (row.concluded_at as string) ?? null,
      sourceSessionId: (row.source_session_id as number) ?? null,
    }
  }

  function mapThreadDevelopment(row: Record<string, unknown>): ThreadDevelopment {
    return {
      id: row.id as number,
      threadId: row.thread_id as number,
      sessionId: row.session_id as number,
      content: row.content as string,
      createdAt: row.created_at as string,
    }
  }

  function mapThreadEntity(row: Record<string, unknown>): ThreadEntity {
    return {
      threadId: row.thread_id as number,
      entityType: row.entity_type as string,
      entitySlug: row.entity_slug as string,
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

  function mapSceneBeat(row: Record<string, unknown>): SceneBeat {
    return {
      id: row.id as number,
      sceneSlug: row.scene_slug as string,
      description: row.description as string,
      anchorHeader: (row.anchor_header as string) ?? null,
      sortOrder: row.sort_order as number,
      createdAt: row.created_at as string,
    }
  }

  function mapBeatOutcome(row: Record<string, unknown>): SceneBeatOutcome {
    return {
      id: row.id as number,
      beatId: row.beat_id as number,
      description: row.description as string,
      sortOrder: row.sort_order as number,
    }
  }

  function mapSceneOutcome(row: Record<string, unknown>): SceneOutcome {
    return {
      id: row.id as number,
      sceneSlug: row.scene_slug as string,
      title: row.title as string,
      description: (row.description as string) ?? null,
      sortOrder: row.sort_order as number,
    }
  }

  function mapBeatUsage(row: Record<string, unknown>): SessionBeatUsage {
    return {
      sessionId: row.session_id as number,
      beatId: row.beat_id as number,
      outcomeId: (row.outcome_id as number) ?? null,
      customOutcome: (row.custom_outcome as string) ?? null,
      usedAt: row.used_at as string,
    }
  }

  function mapFlowBlock(row: Record<string, unknown>): SessionFlowBlock {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      blockType: row.block_type as SessionFlowBlock['blockType'],
      sceneSlug: (row.scene_slug as string) ?? null,
      content: (row.content as string) ?? null,
      sortOrder: row.sort_order as number,
    }
  }

  function mapSessionRecap(row: Record<string, unknown>): SessionRecap {
    return {
      sessionId: row.session_id as number,
      playerRecap: (row.player_recap as string) ?? null,
      stateSnapshot: (row.state_snapshot as string) ?? null,
      currentStep: row.current_step as string,
    }
  }

  const db: Database = {
    close() {
      sqlite.close()
    },

    ai,

    createSession(input = {}) {
      const { vaultSessionSlug, phase = 'prep' } = input
      const { m } = sqlite.prepare(
        "SELECT COALESCE(MAX(sort_order), -1) as m FROM sessions WHERE phase IN ('prep', 'ready')"
      ).get() as { m: number }

      let id: number
      sqlite.transaction(() => {
        const result = sqlite.prepare(
          'INSERT INTO sessions (vault_session_slug, phase, sort_order) VALUES (?, ?, ?)'
        ).run(vaultSessionSlug ?? '_tmp', phase, m + 1)
        id = result.lastInsertRowid as number
        if (!vaultSessionSlug) {
          sqlite.prepare('UPDATE sessions SET vault_session_slug = ? WHERE id = ?').run(`session-${id}`, id)
        }
      })()

      return mapSession(sqlite.prepare('SELECT * FROM sessions WHERE id = ?').get(id!) as Record<string, unknown>)
    },

    getSession(id) {
      const row = sqlite.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapSession(row) : undefined
    },

    updateSessionPhase(id, phase) {
      sqlite.prepare('UPDATE sessions SET phase = ? WHERE id = ?').run(phase, id)
    },

    startSession(id) {
      return sqlite.transaction(() => {
        const running = sqlite.prepare("SELECT id FROM sessions WHERE phase = 'run'").get()
        if (running) throw new Error('A session is already running')
        const { maxNum } = sqlite.prepare(
          'SELECT COALESCE(MAX(session_number), 0) as maxNum FROM sessions'
        ).get() as { maxNum: number }
        sqlite.prepare(
          "UPDATE sessions SET phase = 'run', run_started_at = datetime('now'), session_number = ? WHERE id = ?"
        ).run(maxNum + 1, id)
        return mapSession(sqlite.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as Record<string, unknown>)
      })()
    },

    reorderSessions(orderedIds) {
      const update = sqlite.prepare('UPDATE sessions SET sort_order = ? WHERE id = ?')
      sqlite.transaction((ids: number[]) => {
        ids.forEach((sessionId, index) => update.run(index, sessionId))
      })(orderedIds)
    },

    updateSessionTitle(id, title) {
      sqlite.prepare('UPDATE sessions SET title = ? WHERE id = ?').run(title, id)
    },

    updateVaultSlug(id, slug) {
      sqlite.prepare('UPDATE sessions SET vault_session_slug = ? WHERE id = ?').run(slug, id)
    },

    listSessions() {
      const prepRows = sqlite.prepare(
        "SELECT * FROM sessions WHERE phase IN ('prep', 'ready') ORDER BY sort_order ASC, id ASC"
      ).all() as Record<string, unknown>[]
      const archiveRows = sqlite.prepare(
        "SELECT * FROM sessions WHERE phase NOT IN ('prep', 'ready') ORDER BY run_started_at DESC, id DESC"
      ).all() as Record<string, unknown>[]
      return [...prepRows, ...archiveRows].map(mapSession)
    },

    addCombatant(sessionId, { name, maxHp, currentHp, maxStress, currentStress, armorSlots, armorSlotsUsed, isPlayer, evasion, thresholdMajor, thresholdSevere, pcSlug }) {
      const stmt = sqlite.prepare('INSERT INTO combatants (session_id, name, initiative, max_hp, current_hp, max_stress, current_stress, armor_slots, armor_slots_used, is_player, evasion, threshold_major, threshold_severe, pc_slug) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      const result = stmt.run(sessionId, name, maxHp, currentHp, maxStress ?? 0, currentStress ?? 0, armorSlots ?? 0, armorSlotsUsed ?? 0, isPlayer ? 1 : 0, evasion ?? 0, thresholdMajor ?? 0, thresholdSevere ?? 0, pcSlug ?? null)
      return mapCombatant(sqlite.prepare('SELECT * FROM combatants WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getCombatants(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM combatants WHERE session_id = ? ORDER BY is_player DESC, name ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapCombatant)
    },

    updateCombatant(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.currentHp !== undefined) { sets.push('current_hp = ?'); values.push(updates.currentHp) }
      if (updates.currentStress !== undefined) { sets.push('current_stress = ?'); values.push(updates.currentStress) }
      if (updates.armorSlotsUsed !== undefined) { sets.push('armor_slots_used = ?'); values.push(updates.armorSlotsUsed) }
      if (updates.conditions !== undefined) { sets.push('conditions = ?'); values.push(updates.conditions) }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE combatants SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    removeCombatant(id) {
      sqlite.prepare('DELETE FROM combatants WHERE id = ?').run(id)
    },

    syncPcCombatant(pcSlug, data) {
      const row = sqlite.prepare(
        'SELECT c.* FROM combatants c JOIN combat_state cs ON c.session_id = cs.session_id WHERE cs.active = 1 AND c.pc_slug = ?'
      ).get(pcSlug) as Record<string, unknown> | undefined
      if (!row) return null
      const sets: string[] = []
      const values: unknown[] = []
      if (data.maxHp !== undefined) { sets.push('max_hp = ?'); values.push(data.maxHp) }
      if (data.maxStress !== undefined) { sets.push('max_stress = ?'); values.push(data.maxStress) }
      if (data.armorSlots !== undefined) { sets.push('armor_slots = ?'); values.push(data.armorSlots) }
      if (data.evasion !== undefined) { sets.push('evasion = ?'); values.push(data.evasion) }
      if (data.thresholdMajor !== undefined) { sets.push('threshold_major = ?'); values.push(data.thresholdMajor) }
      if (data.thresholdSevere !== undefined) { sets.push('threshold_severe = ?'); values.push(data.thresholdSevere) }
      if (sets.length === 0) return mapCombatant(row)
      values.push(row.id)
      sqlite.prepare(`UPDATE combatants SET ${sets.join(', ')} WHERE id = ?`).run(...values)
      return mapCombatant(sqlite.prepare('SELECT * FROM combatants WHERE id = ?').get(row.id) as Record<string, unknown>)
    },

    ensureCombatState(sessionId) {
      sqlite.prepare('INSERT OR IGNORE INTO combat_state (session_id, round, turn_index, active, fear, hope) VALUES (?, 1, 0, 0, 0, 0)').run(sessionId)
    },

    startCombat(sessionId) {
      db.ensureCombatState(sessionId)
      sqlite.prepare('UPDATE combat_state SET active = 1, round = 1, turn_index = 0 WHERE session_id = ?').run(sessionId)
    },

    getCombatState(sessionId) {
      const row = sqlite.prepare('SELECT * FROM combat_state WHERE session_id = ?').get(sessionId) as Record<string, unknown> | undefined
      if (!row) return undefined
      return {
        sessionId: row.session_id as number,
        round: row.round as number,
        turnIndex: (row.turn_index as number) ?? 0,
        fear: (row.fear as number) ?? 0,
        hope: (row.hope as number) ?? 0,
        active: Boolean(row.active),
      }
    },

    updateFearHope(sessionId, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.fear !== undefined) { sets.push('fear = ?'); values.push(updates.fear) }
      if (updates.hope !== undefined) { sets.push('hope = ?'); values.push(updates.hope) }
      if (updates.round !== undefined) { sets.push('round = ?'); values.push(updates.round) }
      if (sets.length === 0) return
      values.push(sessionId)
      sqlite.prepare(`UPDATE combat_state SET ${sets.join(', ')} WHERE session_id = ?`).run(...values)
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

    addTimelineEvent(sessionId, { eventType, content, entityRef, beatId }) {
      const stmt = sqlite.prepare('INSERT INTO timeline_events (session_id, event_type, content, entity_ref, beat_id) VALUES (?, ?, ?, ?, ?)')
      const result = stmt.run(sessionId, eventType, content, entityRef ?? null, beatId ?? null)
      return mapTimelineEvent(sqlite.prepare('SELECT * FROM timeline_events WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getTimelineEvents(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM timeline_events WHERE session_id = ? ORDER BY created_at ASC, id ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapTimelineEvent)
    },

    getTimelineEvent(id) {
      const row = sqlite.prepare('SELECT * FROM timeline_events WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapTimelineEvent(row) : undefined
    },

    deleteTimelineEvent(id) {
      sqlite.prepare('DELETE FROM timeline_events WHERE id = ?').run(id)
    },

    updateTimelineEvent(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if ('editedContent' in updates) {
        sets.push('edited_content = ?')
        values.push(updates.editedContent ?? null)
      }
      if ('deleted' in updates) {
        sets.push('deleted = ?')
        values.push(updates.deleted ? 1 : 0)
      }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE timeline_events SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    getTimelineEventEntities(eventId) {
      const rows = sqlite.prepare('SELECT * FROM timeline_event_entities WHERE event_id = ?').all(eventId) as Record<string, unknown>[]
      return rows.map(mapTimelineEventEntity)
    },

    setTimelineEventEntities(eventId, entities) {
      const deleteStmt = sqlite.prepare('DELETE FROM timeline_event_entities WHERE event_id = ?')
      const insertStmt = sqlite.prepare('INSERT INTO timeline_event_entities (event_id, entity_type, entity_slug) VALUES (?, ?, ?)')
      const run = sqlite.transaction(() => {
        deleteStmt.run(eventId)
        for (const e of entities) {
          insertStmt.run(eventId, e.entityType, e.entitySlug)
        }
      })
      run()
    },

    createThread({ title, description, priority, sourceSessionId }) {
      const stmt = sqlite.prepare('INSERT INTO threads (title, description, priority, source_session_id) VALUES (?, ?, ?, ?)')
      const result = stmt.run(title, description ?? null, priority ?? 'active', sourceSessionId ?? null)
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
      const { sets, values } = buildUpdateClause(updates)
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE threads SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    deleteThread(id) {
      sqlite.prepare('DELETE FROM threads WHERE id = ?').run(id)
    },

    addThreadDevelopment(threadId, sessionId, content) {
      const stmt = sqlite.prepare('INSERT INTO thread_developments (thread_id, session_id, content) VALUES (?, ?, ?)')
      const result = stmt.run(threadId, sessionId, content)
      return mapThreadDevelopment(sqlite.prepare('SELECT * FROM thread_developments WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getThreadDevelopments(threadId) {
      const rows = sqlite.prepare('SELECT * FROM thread_developments WHERE thread_id = ? ORDER BY created_at ASC, id ASC').all(threadId) as Record<string, unknown>[]
      return rows.map(mapThreadDevelopment)
    },

    deleteThreadDevelopment(id) {
      sqlite.prepare('DELETE FROM thread_developments WHERE id = ?').run(id)
    },

    setThreadEntities(threadId, entities) {
      const deleteStmt = sqlite.prepare('DELETE FROM thread_entities WHERE thread_id = ?')
      const insertStmt = sqlite.prepare('INSERT INTO thread_entities (thread_id, entity_type, entity_slug) VALUES (?, ?, ?)')
      const run = sqlite.transaction(() => {
        deleteStmt.run(threadId)
        for (const e of entities) {
          insertStmt.run(threadId, e.entityType, e.entitySlug)
        }
      })
      run()
    },

    getThreadEntities(threadId) {
      const rows = sqlite.prepare('SELECT * FROM thread_entities WHERE thread_id = ?').all(threadId) as Record<string, unknown>[]
      return rows.map(mapThreadEntity)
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
      const { sets, values } = buildUpdateClause(updates)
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

    createSceneBeat({ sceneSlug, description, anchorHeader, sortOrder }) {
      const stmt = sqlite.prepare('INSERT INTO scene_beats (scene_slug, description, anchor_header, sort_order) VALUES (?, ?, ?, ?)')
      const result = stmt.run(sceneSlug, description, anchorHeader, sortOrder)
      return mapSceneBeat(sqlite.prepare('SELECT * FROM scene_beats WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getSceneBeats(sceneSlug) {
      const rows = sqlite.prepare('SELECT * FROM scene_beats WHERE scene_slug = ? ORDER BY sort_order ASC, id ASC').all(sceneSlug) as Record<string, unknown>[]
      return rows.map(mapSceneBeat)
    },

    updateSceneBeat(id, updates) {
      const { sets, values } = buildUpdateClause(updates)
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE scene_beats SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    deleteSceneBeat(id) {
      sqlite.prepare('DELETE FROM scene_beats WHERE id = ?').run(id)
    },

    createBeatOutcome({ beatId, description, sortOrder }) {
      const stmt = sqlite.prepare('INSERT INTO scene_beat_outcomes (beat_id, description, sort_order) VALUES (?, ?, ?)')
      const result = stmt.run(beatId, description, sortOrder)
      return mapBeatOutcome(sqlite.prepare('SELECT * FROM scene_beat_outcomes WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getBeatOutcomes(beatId) {
      const rows = sqlite.prepare('SELECT * FROM scene_beat_outcomes WHERE beat_id = ? ORDER BY sort_order ASC, id ASC').all(beatId) as Record<string, unknown>[]
      return rows.map(mapBeatOutcome)
    },

    updateBeatOutcome(id, updates) {
      const { sets, values } = buildUpdateClause(updates)
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE scene_beat_outcomes SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    deleteBeatOutcome(id) {
      sqlite.prepare('DELETE FROM scene_beat_outcomes WHERE id = ?').run(id)
    },

    createSceneOutcome({ sceneSlug, title, description, sortOrder }) {
      const stmt = sqlite.prepare('INSERT INTO scene_outcomes (scene_slug, title, description, sort_order) VALUES (?, ?, ?, ?)')
      const result = stmt.run(sceneSlug, title, description ?? null, sortOrder)
      return mapSceneOutcome(sqlite.prepare('SELECT * FROM scene_outcomes WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getSceneOutcomes(sceneSlug) {
      const rows = sqlite.prepare('SELECT * FROM scene_outcomes WHERE scene_slug = ? ORDER BY sort_order ASC, id ASC').all(sceneSlug) as Record<string, unknown>[]
      return rows.map(mapSceneOutcome)
    },

    updateSceneOutcome(id, updates) {
      const { sets, values } = buildUpdateClause(updates)
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE scene_outcomes SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    deleteSceneOutcome(id) {
      sqlite.prepare('DELETE FROM scene_outcomes WHERE id = ?').run(id)
    },

    markBeatUsed(sessionId, { beatId, outcomeId, customOutcome }) {
      const stmt = sqlite.prepare('INSERT OR REPLACE INTO session_beat_usage (session_id, beat_id, outcome_id, custom_outcome) VALUES (?, ?, ?, ?)')
      stmt.run(sessionId, beatId, outcomeId ?? null, customOutcome ?? null)
      return mapBeatUsage(sqlite.prepare('SELECT * FROM session_beat_usage WHERE session_id = ? AND beat_id = ?').get(sessionId, beatId) as Record<string, unknown>)
    },

    deleteBeatUsage(sessionId, beatId) {
      sqlite.prepare('DELETE FROM session_beat_usage WHERE session_id = ? AND beat_id = ?').run(sessionId, beatId)
    },

    getBeatUsage(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM session_beat_usage WHERE session_id = ? ORDER BY used_at ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapBeatUsage)
    },

    createFlowBlock(sessionId, { blockType, sceneSlug, content, sortOrder }) {
      const stmt = sqlite.prepare('INSERT INTO session_flow_blocks (session_id, block_type, scene_slug, content, sort_order) VALUES (?, ?, ?, ?, ?)')
      const result = stmt.run(sessionId, blockType, sceneSlug ?? null, content ?? null, sortOrder)
      return mapFlowBlock(sqlite.prepare('SELECT * FROM session_flow_blocks WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getFlowBlocks(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM session_flow_blocks WHERE session_id = ? ORDER BY sort_order ASC, id ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapFlowBlock)
    },

    updateFlowBlock(id, updates) {
      const { sets, values } = buildUpdateClause(updates)
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE session_flow_blocks SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    deleteFlowBlock(id) {
      sqlite.prepare('DELETE FROM session_flow_blocks WHERE id = ?').run(id)
    },

    reorderFlowBlocks(sessionId, orderedIds) {
      const stmt = sqlite.prepare('UPDATE session_flow_blocks SET sort_order = ? WHERE id = ? AND session_id = ?')
      const run = sqlite.transaction(() => {
        orderedIds.forEach((id, index) => {
          stmt.run(index, id, sessionId)
        })
      })
      run()
    },

    getActiveSceneSlug(sessionId) {
      const row = sqlite.prepare('SELECT active_scene_slug FROM sessions WHERE id = ?').get(sessionId) as Record<string, unknown> | undefined
      return (row?.active_scene_slug as string) ?? null
    },

    setActiveSceneSlug(sessionId, slug) {
      sqlite.prepare('UPDATE sessions SET active_scene_slug = ? WHERE id = ?').run(slug, sessionId)
    },

    getSessionRecap(sessionId) {
      const row = sqlite.prepare('SELECT * FROM session_recap WHERE session_id = ?').get(sessionId) as Record<string, unknown> | undefined
      return row ? mapSessionRecap(row) : undefined
    },

    upsertSessionRecap(sessionId, updates) {
      const existing = sqlite.prepare('SELECT session_id FROM session_recap WHERE session_id = ?').get(sessionId)
      if (!existing) {
        sqlite.prepare('INSERT INTO session_recap (session_id, player_recap, state_snapshot, current_step) VALUES (?, ?, ?, ?)').run(
          sessionId,
          updates.playerRecap ?? null,
          updates.stateSnapshot ?? null,
          updates.currentStep ?? 'timeline',
        )
      } else {
        const sets: string[] = []
        const values: unknown[] = []
        if ('playerRecap' in updates) { sets.push('player_recap = ?'); values.push(updates.playerRecap ?? null) }
        if ('stateSnapshot' in updates) { sets.push('state_snapshot = ?'); values.push(updates.stateSnapshot ?? null) }
        if ('currentStep' in updates) { sets.push('current_step = ?'); values.push(updates.currentStep) }
        if (sets.length > 0) {
          values.push(sessionId)
          sqlite.prepare(`UPDATE session_recap SET ${sets.join(', ')} WHERE session_id = ?`).run(...values)
        }
      }
    },

    finishSession(sessionId) {
      sqlite.prepare('UPDATE sessions SET phase = ? WHERE id = ?').run('finished', sessionId)
    },
  }

  return db
}
