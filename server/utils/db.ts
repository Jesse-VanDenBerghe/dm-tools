import BetterSqlite3 from 'better-sqlite3'
import { createError } from 'h3'
import { createAiTables, type AiDatabase } from './aiDb'
import { clampInt } from './daggerheart'
import { withoutStatParts } from '~/utils/narrativeTimeline'
import type { ArtOwnerType } from '~/utils/artOwner'
import type { CombatAttackRecord } from '~/types/combat'
import type { EncounterActionRecord } from '~/types/encounterActions'
import type {
  Countdown,
  CountdownScope,
  CountdownType,
  TableVisibility,
  DeathMoveRecord,
  DeathMoveType,
  FollowUp,
  FollowUpStatus,
  QuickNoteKind,
  SessionReference,
  SessionReferenceType,
  SessionReferenceInput,
  SessionWatchItem,
  WatchItemKind,
} from '~/types/daggerheart'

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
  completedSteps: string[]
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
  notes: string
  isPlayer: boolean
  evasion: number
  thresholdMajor: number
  thresholdSevere: number
  pcSlug: string | null
  sourceSlug: string | null
  sourceType?: 'adversary' | 'npc'
  currentHope: number
  mapX: number | null
  mapY: number | null
  statBlock?: Record<string, unknown>
  features?: string
}

export interface SessionMapToken {
  id: number
  sessionId: number
  entityType: 'npc'
  entitySlug: string
  label: string
  mapX: number | null
  mapY: number | null
}

export interface StoredCombatAttack {
  record: CombatAttackRecord
  generation: number
  attacker: Combatant
  target: Combatant
  pendingPc: Combatant | null
}

export interface StoredEncounterAction {
  record: EncounterActionRecord
  generation: number
  source: Combatant | SessionReference
  target: Combatant | null
  /** every target at prepare time; older rows only have target */
  targets?: Combatant[]
  /** PCs whose vault sheet still needs the applied state; older rows use pendingPc */
  pendingPcs?: Combatant[]
  /** ids in pendingPcs whose Stress or armor was changed by a step */
  pendingPcStress?: number[]
  pendingPc: Combatant | null
}

export interface CombatState {
  sessionId: number
  round: number
  turnIndex: number
  fear: number
  hope: number
  active: boolean
  environmentReferenceIds?: number[]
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
  noteKind: QuickNoteKind | null
  sceneSlug: string | null
  metadata: Record<string, unknown> | null
  followUpId: number | null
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

export type TableImageOwnerType = 'scene' | 'scene_combat' | 'session' | 'campaign' | ArtOwnerType
/** Token picture crop: centre as image fractions, zoom 1..4, aspect = width / height. */
export interface TokenCrop { x: number; y: number; zoom: number; aspect: number }
export interface TableReveal { ownerType: ArtOwnerType; ownerRef: string; label: string }
export interface SceneImage { id: number; filename: string; position: number; shown: boolean }

export interface Database {
  close(): void
  transaction<T>(callback: () => T): T
  getCombatGeneration(sessionId: number): number
  insertCombatAttack(input: Omit<StoredCombatAttack, 'record'> & { record: Omit<CombatAttackRecord, 'id'> }): CombatAttackRecord
  getStoredCombatAttack(id: number, sessionId: number): StoredCombatAttack | undefined
  saveCombatAttack(attack: StoredCombatAttack): void
  insertEncounterAction(input: Omit<StoredEncounterAction, 'record'> & { record: Omit<EncounterActionRecord, 'id'> }): EncounterActionRecord
  getStoredEncounterAction(id: number, sessionId: number): StoredEncounterAction | undefined
  listStoredEncounterActions(sessionId: number): StoredEncounterAction[]
  /** Copies a template's features into the combatants and references made from it, in sessions not yet finished. */
  syncTemplateActions(type: 'adversary' | 'npc' | 'environment', slug: string, actions: unknown): void
  saveEncounterAction(action: StoredEncounterAction): void
  ai: AiDatabase

  createSession(input?: { vaultSessionSlug?: string; phase?: string }): Session
  getSession(id: number): Session | undefined
  updateSessionPhase(id: number, phase: string): void
  deleteSession(id: number): void
  markSessionPrep(id: number, mode?: 'preserve' | 'reset'): Session
  startSession(id: number): Session
  reorderSessions(orderedIds: number[]): void
  updateSessionTitle(id: number, title: string | null): void
  updateVaultSlug(id: number, slug: string): void
  listSessions(): Session[]

  addCombatant(sessionId: number, input: { name: string; maxHp: number; currentHp: number; maxStress?: number; currentStress?: number; armorSlots?: number; armorSlotsUsed?: number; conditions?: string; notes?: string; isPlayer: boolean; evasion?: number; thresholdMajor?: number; thresholdSevere?: number; pcSlug?: string; sourceSlug?: string; sourceType?: 'adversary' | 'npc'; currentHope?: number; statBlock?: Record<string, unknown>; features?: string }): Combatant
  getCombatants(sessionId: number): Combatant[]
  getCombatant(id: number): Combatant | undefined
  getActivePcCombatant(pcSlug: string): Combatant | undefined
  updateCombatant(id: number, updates: Partial<Pick<Combatant, 'currentHp' | 'currentStress' | 'armorSlotsUsed' | 'conditions' | 'currentHope'>>): void
  removeCombatant(id: number): void
  setCombatantPosition(id: number, x: number | null, y?: number | null): void
  syncPcCombatant(pcSlug: string, data: { maxHp?: number; maxStress?: number; armorSlots?: number; evasion?: number; thresholdMajor?: number; thresholdSevere?: number; currentHope?: number }): Combatant | null

  listMapTokens(sessionId: number): SessionMapToken[]
  getMapToken(id: number): SessionMapToken | undefined
  addMapToken(sessionId: number, input: { entityType?: 'npc'; entitySlug: string; label: string; mapX?: number | null; mapY?: number | null }): SessionMapToken
  setMapTokenPosition(id: number, x: number | null, y?: number | null): void
  deleteMapToken(id: number): void
  clearMapTokens(sessionId: number): void

  ensureCombatState(sessionId: number, initialFear?: number): void
  startCombat(sessionId: number): void
  setCombatEnvironmentReferences(sessionId: number, referenceIds: number[]): void
  getCombatState(sessionId: number): CombatState | undefined
  updateFearHope(sessionId: number, updates: { fear?: number; hope?: number; round?: number }): void
  getCampaignFear(): number | undefined
  advanceTurn(sessionId: number): void
  endCombat(sessionId: number): void

  addTimelineEvent(sessionId: number, input: { eventType: string; content: string; entityRef?: string; beatId?: number; noteKind?: QuickNoteKind; sceneSlug?: string | null; metadata?: Record<string, unknown>; insertBeforeEventId?: number }): TimelineEvent
  getTimelineEvents(sessionId: number): TimelineEvent[]
  reorderTimelineEvents(sessionId: number, orderedIds: number[]): void
  getTimelineEvent(id: number): TimelineEvent | undefined
  deleteTimelineEvent(id: number): void
  updateTimelineEvent(id: number, updates: { editedContent?: string | null; deleted?: boolean; content?: string; metadata?: Record<string, unknown> | null }): void
  getTimelineEventEntities(eventId: number): TimelineEventEntity[]
  setTimelineEventEntities(eventId: number, entities: { entityType: string; entitySlug: string }[]): void

  createFollowUp(sessionId: number, input: { timelineEventId?: number; kind: QuickNoteKind; content: string; sceneSlug?: string | null }): FollowUp
  getFollowUp(id: number): FollowUp | undefined
  listFollowUps(input?: { sessionId?: number; statuses?: FollowUpStatus[] }): FollowUp[]
  updateFollowUp(id: number, updates: { status?: FollowUpStatus; threadId?: number | null; resolutionNote?: string | null }): FollowUp

  createCountdown(sessionId: number, input: { label: string; type: CountdownType; scope: CountdownScope; current?: number; max: number; sceneSlug?: string | null; createFollowUp?: boolean }): Countdown
  getCountdown(id: number): Countdown | undefined
  listCountdowns(sessionId: number, activeSceneSlug?: string | null): Countdown[]
  tickCountdown(id: number, amount?: number): { countdown: Countdown; completed: boolean }
  resetCountdown(id: number): Countdown
  updateCountdown(id: number, updates: { label?: string; current?: number; max?: number; active?: boolean; tableVisibility?: TableVisibility }): Countdown
  deleteCountdown(id: number): void

  getTableImage(type: TableImageOwnerType, ref: string): string | null
  /** Returns the replaced filename (or null) so the caller can delete the old file. */
  setTableImage(type: TableImageOwnerType, ref: string, filename: string): string | null
  /** Returns the cleared filename (or null) so the caller can delete the file. */
  clearTableImage(type: TableImageOwnerType, ref: string): string | null
  getTableReveal(sessionId: number): TableReveal | null
  setTableReveal(sessionId: number, reveal: TableReveal): void
  clearTableReveal(sessionId: number): void
  getTableImageCrop(type: TableImageOwnerType, ref: string): TokenCrop | null
  listTokenImages(type: ArtOwnerType): Array<{ ref: string; filename: string; crop: TokenCrop | null }>
  /** Each scene's cover: its picked gallery image, else the first (like getTableImage('scene')). */
  listSceneCovers(): Array<{ ref: string; filename: string }>
  setTableImageCrop(type: TableImageOwnerType, ref: string, crop: TokenCrop | null): void
  listSceneImages(sceneSlug: string): SceneImage[]
  addSceneImage(sceneSlug: string, filename: string): number
  /** Returns the deleted filename (or null) so the caller can delete the file. */
  deleteSceneImage(sceneSlug: string, id: number): string | null
  updateSceneImageOrder(sceneSlug: string, ids: number[]): void
  setShownSceneImage(sceneSlug: string, id: number | null): void

  createWatchItem(input: { sourceSessionId?: number | null; kind: WatchItemKind; label: string; entityType?: string | null; entitySlug?: string | null; threadId?: number | null }): SessionWatchItem
  listWatchItems(includeResolved?: boolean): SessionWatchItem[]
  resolveWatchItem(id: number): void

  createSessionReference(sessionId: number, input: SessionReferenceInput): SessionReference
  importSessionReferences(sessionId: number, inputs: SessionReferenceInput[], sceneSlug?: string): SessionReference[]
  listSessionReferences(sessionId: number): SessionReference[]
  deleteSessionReference(id: number): void

  recordDeathMove(sessionId: number, input: { combatantId?: number | null; combatantName: string; move: DeathMoveType; outcome?: string | null; scar?: string | null; retired?: boolean }): DeathMoveRecord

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
  getSceneBeat(id: number): SceneBeat | undefined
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
  upsertSessionRecap(sessionId: number, updates: { playerRecap?: string; stateSnapshot?: string; currentStep?: string; completedSteps?: string[] }): void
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
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS timeline_event_entities (
      event_id INTEGER NOT NULL REFERENCES timeline_events(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_slug TEXT NOT NULL,
      PRIMARY KEY (event_id, entity_type, entity_slug)
    );

    CREATE TABLE IF NOT EXISTS session_map_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL DEFAULT 'npc',
      entity_slug TEXT NOT NULL,
      label TEXT NOT NULL,
      map_x REAL,
      map_y REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN source_slug TEXT') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN source_type TEXT') } catch {}
  try { sqlite.exec("ALTER TABLE countdowns ADD COLUMN table_visibility TEXT NOT NULL DEFAULT 'hidden'") } catch {}
  try { sqlite.exec("ALTER TABLE combatants ADD COLUMN notes TEXT NOT NULL DEFAULT ''") } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN stat_block_json TEXT') } catch {}
  // Adversaries added before source_slug existed: their stat block stores the entity slug.
  sqlite.exec("UPDATE combatants SET source_slug = json_extract(stat_block_json, '$.slug') WHERE source_slug IS NULL AND is_player = 0 AND stat_block_json IS NOT NULL")
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN features TEXT') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN map_x REAL') } catch {}
  try { sqlite.exec('ALTER TABLE combatants ADD COLUMN map_y REAL') } catch {}
  try { sqlite.exec('ALTER TABLE combat_state ADD COLUMN generation INTEGER NOT NULL DEFAULT 0') } catch {}
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS combat_attacks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      record_json TEXT NOT NULL,
      context_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS encounter_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      record_json TEXT NOT NULL,
      context_json TEXT NOT NULL
    )
  `)
  const combatantColsBeforeHope = sqlite.prepare('PRAGMA table_info(combatants)').all() as Array<{ name: string }>
  const addedCurrentHope = !combatantColsBeforeHope.some(column => column.name === 'current_hope')
  if (addedCurrentHope) sqlite.exec('ALTER TABLE combatants ADD COLUMN current_hope INTEGER NOT NULL DEFAULT 0')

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
      current_step TEXT NOT NULL DEFAULT 'timeline',
      completed_steps_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS daggerheart_campaign_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      fear INTEGER NOT NULL DEFAULT 0,
      initialized_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS follow_ups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      timeline_event_id INTEGER REFERENCES timeline_events(id) ON DELETE SET NULL,
      kind TEXT NOT NULL DEFAULT 'note',
      content TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      scene_slug TEXT,
      thread_id INTEGER REFERENCES threads(id) ON DELETE SET NULL,
      resolution_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS countdowns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER REFERENCES sessions(id) ON DELETE CASCADE,
      scene_slug TEXT,
      scope TEXT NOT NULL DEFAULT 'session',
      label TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'standard',
      current INTEGER NOT NULL DEFAULT 0,
      max INTEGER NOT NULL DEFAULT 4,
      create_follow_up INTEGER NOT NULL DEFAULT 0,
      completed_count INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      table_visibility TEXT NOT NULL DEFAULT 'hidden',
      rules_version INTEGER NOT NULL DEFAULT 2,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS table_images (
      owner_type TEXT NOT NULL,
      owner_ref TEXT NOT NULL,
      filename TEXT NOT NULL,
      PRIMARY KEY (owner_type, owner_ref)
    );

    CREATE TABLE IF NOT EXISTS table_reveals (
      session_id INTEGER PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
      owner_type TEXT NOT NULL,
      owner_ref TEXT NOT NULL,
      label TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scene_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scene_slug TEXT NOT NULL,
      filename TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      shown INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS spotlight_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      actor_type TEXT NOT NULL,
      actor_ref TEXT,
      actor_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS session_watch_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
      kind TEXT NOT NULL DEFAULT 'reminder',
      label TEXT NOT NULL,
      entity_type TEXT,
      entity_slug TEXT,
      thread_id INTEGER REFERENCES threads(id) ON DELETE SET NULL,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS session_references (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      reference_type TEXT NOT NULL,
      label TEXT NOT NULL,
      details TEXT,
      max_hp INTEGER NOT NULL DEFAULT 0,
      max_stress INTEGER NOT NULL DEFAULT 0,
      armor_slots INTEGER NOT NULL DEFAULT 0,
      evasion INTEGER NOT NULL DEFAULT 0,
      threshold_major INTEGER NOT NULL DEFAULT 0,
      threshold_severe INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS death_moves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      combatant_id INTEGER,
      combatant_name TEXT NOT NULL,
      move TEXT NOT NULL,
      outcome TEXT,
      scar TEXT,
      retired INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_follow_ups_session_status ON follow_ups(session_id, status);
    CREATE INDEX IF NOT EXISTS idx_countdowns_session_active ON countdowns(session_id, active);
    CREATE INDEX IF NOT EXISTS idx_spotlight_session ON spotlight_history(session_id, id DESC);
  `)

  const combatStateCols = sqlite.prepare('PRAGMA table_info(combat_state)').all() as Array<{ name: string }>
  if (!combatStateCols.some(c => c.name === 'environment_reference_ids_json')) {
    sqlite.exec('ALTER TABLE combat_state ADD COLUMN environment_reference_ids_json TEXT')
  }
  if (!combatStateCols.some(c => c.name === 'fear')) {
    sqlite.exec('ALTER TABLE combat_state ADD COLUMN fear INTEGER NOT NULL DEFAULT 0')
  }
  if (!combatStateCols.some(c => c.name === 'hope')) {
    sqlite.exec('ALTER TABLE combat_state ADD COLUMN hope INTEGER NOT NULL DEFAULT 0')
  }

  try { sqlite.exec('ALTER TABLE table_images ADD COLUMN crop_json TEXT') } catch {}
  // Scenes moved from one table_images slot to a gallery; carry the old image over as the first one.
  sqlite.transaction(() => {
    sqlite.exec("INSERT INTO scene_images (scene_slug, filename) SELECT owner_ref, filename FROM table_images WHERE owner_type = 'scene'")
    sqlite.exec("DELETE FROM table_images WHERE owner_type = 'scene'")
  })()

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
  if (!timelineCols.some(c => c.name === 'sort_order')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0')
    sqlite.exec(`
      UPDATE timeline_events AS target
      SET sort_order = (
        SELECT COUNT(*) FROM timeline_events AS preceding
        WHERE preceding.session_id = target.session_id
          AND (preceding.created_at < target.created_at
            OR (preceding.created_at = target.created_at AND preceding.id < target.id))
      )
    `)
  }
  if (!timelineCols.some(c => c.name === 'beat_id')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN beat_id INTEGER')
  }
  if (!timelineCols.some(c => c.name === 'edited_content')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN edited_content TEXT')
  }
  if (!timelineCols.some(c => c.name === 'deleted')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0')
  }
  if (!timelineCols.some(c => c.name === 'note_kind')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN note_kind TEXT')
  }
  if (!timelineCols.some(c => c.name === 'scene_slug')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN scene_slug TEXT')
  }
  if (!timelineCols.some(c => c.name === 'metadata_json')) {
    sqlite.exec('ALTER TABLE timeline_events ADD COLUMN metadata_json TEXT')
  }

  const recapCols = sqlite.prepare('PRAGMA table_info(session_recap)').all() as Array<{ name: string }>
  if (!recapCols.some(c => c.name === 'completed_steps_json')) {
    sqlite.exec("ALTER TABLE session_recap ADD COLUMN completed_steps_json TEXT NOT NULL DEFAULT '[]'")
  }

  const countdownCols = sqlite.prepare('PRAGMA table_info(countdowns)').all() as Array<{ name: string }>
  if (!countdownCols.some(c => c.name === 'rules_version')) {
    sqlite.exec('ALTER TABLE countdowns ADD COLUMN rules_version INTEGER NOT NULL DEFAULT 1')
  }
  sqlite.exec(`
    UPDATE countdowns
    SET current = CASE WHEN type = 'decreasing' THEN current ELSE max - current END,
        rules_version = 2
    WHERE rules_version < 2
  `)

  const referenceCols = sqlite.prepare('PRAGMA table_info(session_references)').all() as Array<{ name: string }>
  for (const column of ['source_entity_slug', 'source_type', 'source_scene_slug', 'stat_block']) {
    if (!referenceCols.some(existing => existing.name === column)) {
      sqlite.exec(`ALTER TABLE session_references ADD COLUMN ${column} TEXT`)
    }
  }
  for (const column of ['max_hp', 'max_stress', 'armor_slots', 'evasion', 'threshold_major', 'threshold_severe']) {
    if (!referenceCols.some(existing => existing.name === column)) {
      sqlite.exec(`ALTER TABLE session_references ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`)
    }
  }

  const existingCampaignState = sqlite.prepare('SELECT id FROM daggerheart_campaign_state WHERE id = 1').get()
  if (!existingCampaignState) {
    const previous = sqlite.prepare('SELECT fear FROM combat_state ORDER BY session_id DESC LIMIT 1').get() as { fear?: number } | undefined
    if (previous) {
      sqlite.prepare('INSERT INTO daggerheart_campaign_state (id, fear) VALUES (1, ?)').run(clampInt(previous.fear, 0, 12))
    }
  }
  if (addedCurrentHope) {
    sqlite.exec(`
      UPDATE combatants
      SET current_hope = MIN(6, COALESCE((SELECT hope FROM combat_state WHERE combat_state.session_id = combatants.session_id), 0))
      WHERE is_player = 1
        AND COALESCE((SELECT hope FROM combat_state WHERE combat_state.session_id = combatants.session_id), 0) > 0
    `)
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
      notes: (row.notes as string) ?? '',
      isPlayer: Boolean(row.is_player),
      evasion: (row.evasion as number) ?? 0,
      thresholdMajor: (row.threshold_major as number) ?? 0,
      thresholdSevere: (row.threshold_severe as number) ?? 0,
      pcSlug: (row.pc_slug as string) ?? null,
      sourceSlug: (row.source_slug as string) ?? null,
      sourceType: row.source_type === 'npc' ? 'npc' : 'adversary',
      currentHope: (row.current_hope as number) ?? 0,
      mapX: (row.map_x as number) ?? null,
      mapY: (row.map_y as number) ?? null,
      ...(row.stat_block_json ? { statBlock: JSON.parse(row.stat_block_json as string) } : {}),
      ...(row.features !== null && row.features !== undefined ? { features: row.features as string } : {}),
    }
  }

  function mapSessionMapToken(row: Record<string, unknown>): SessionMapToken {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      entityType: 'npc',
      entitySlug: row.entity_slug as string,
      label: row.label as string,
      mapX: (row.map_x as number) ?? null,
      mapY: (row.map_y as number) ?? null,
    }
  }

  function mapTimelineEvent(row: Record<string, unknown>): TimelineEvent {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      eventType: row.event_type as string,
      // older attack, feature and combat-end lines carried "3 HP lost · 1 Fear spent" / "Round 1 · Fear 3"; shown without it
      content: row.event_type === 'combat_attack' || row.event_type === 'combat_action' ? withoutStatParts(row.content as string)
        : row.event_type === 'combat_ended' ? 'Combat ended'
        : row.content as string,
      editedContent: (row.edited_content as string) ?? null,
      deleted: (row.deleted as number) === 1,
      entityRef: (row.entity_ref as string) || null,
      beatId: (row.beat_id as number) ?? null,
      noteKind: (row.note_kind as QuickNoteKind) ?? null,
      sceneSlug: (row.scene_slug as string) ?? null,
      metadata: row.metadata_json ? JSON.parse(row.metadata_json as string) as Record<string, unknown> : null,
      followUpId: (row.follow_up_id as number) ?? null,
      createdAt: row.created_at as string,
    }
  }

  function mapFollowUp(row: Record<string, unknown>): FollowUp {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      timelineEventId: (row.timeline_event_id as number) ?? null,
      kind: row.kind as QuickNoteKind,
      content: row.content as string,
      status: row.status as FollowUpStatus,
      sceneSlug: (row.scene_slug as string) ?? null,
      threadId: (row.thread_id as number) ?? null,
      resolutionNote: (row.resolution_note as string) ?? null,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    }
  }

  function mapCountdown(row: Record<string, unknown>): Countdown {
    return {
      id: row.id as number,
      sessionId: (row.session_id as number) ?? null,
      sceneSlug: (row.scene_slug as string) ?? null,
      scope: row.scope as CountdownScope,
      label: row.label as string,
      type: row.type as CountdownType,
      current: row.current as number,
      max: row.max as number,
      createFollowUp: Boolean(row.create_follow_up),
      completedCount: row.completed_count as number,
      active: Boolean(row.active),
      tableVisibility: row.table_visibility as TableVisibility,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    }
  }

  function mapWatchItem(row: Record<string, unknown>): SessionWatchItem {
    return {
      id: row.id as number,
      sourceSessionId: (row.source_session_id as number) ?? null,
      kind: row.kind as WatchItemKind,
      label: row.label as string,
      entityType: (row.entity_type as string) ?? null,
      entitySlug: (row.entity_slug as string) ?? null,
      threadId: (row.thread_id as number) ?? null,
      resolved: Boolean(row.resolved),
      createdAt: row.created_at as string,
    }
  }

  function mapSessionReference(row: Record<string, unknown>): SessionReference {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      referenceType: row.reference_type as SessionReferenceType,
      label: row.label as string,
      details: (row.details as string) ?? null,
      sourceEntitySlug: (row.source_entity_slug as string) ?? null,
      sourceType: row.source_type === 'npc' ? 'npc' : 'adversary',
      sourceSceneSlug: (row.source_scene_slug as string) ?? null,
      statBlock: row.stat_block ? JSON.parse(row.stat_block as string) : null,
      maxHp: (row.max_hp as number) ?? 0,
      maxStress: (row.max_stress as number) ?? 0,
      armorSlots: (row.armor_slots as number) ?? 0,
      evasion: (row.evasion as number) ?? 0,
      thresholdMajor: (row.threshold_major as number) ?? 0,
      thresholdSevere: (row.threshold_severe as number) ?? 0,
      createdAt: row.created_at as string,
    }
  }

  function mapDeathMove(row: Record<string, unknown>): DeathMoveRecord {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      combatantId: (row.combatant_id as number) ?? null,
      combatantName: row.combatant_name as string,
      move: row.move as DeathMoveType,
      outcome: (row.outcome as string) ?? null,
      scar: (row.scar as string) ?? null,
      retired: Boolean(row.retired),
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
      completedSteps: JSON.parse((row.completed_steps_json as string) || '[]') as string[],
    }
  }

  const db: Database = {
    close() {
      sqlite.close()
    },

    transaction(callback) {
      return sqlite.transaction(callback)()
    },

    getCombatGeneration(sessionId) {
      return (sqlite.prepare('SELECT generation FROM combat_state WHERE session_id = ?').get(sessionId) as { generation: number } | undefined)?.generation ?? 0
    },

    insertCombatAttack({ record, ...context }) {
      const result = sqlite.prepare('INSERT INTO combat_attacks (session_id, record_json, context_json) VALUES (?, ?, ?)').run(record.sessionId, JSON.stringify(record), JSON.stringify(context))
      const saved = { ...record, id: Number(result.lastInsertRowid) }
      sqlite.prepare('UPDATE combat_attacks SET record_json = ? WHERE id = ?').run(JSON.stringify(saved), saved.id)
      return saved
    },

    getStoredCombatAttack(id, sessionId) {
      const row = sqlite.prepare('SELECT record_json, context_json FROM combat_attacks WHERE id = ? AND session_id = ?').get(id, sessionId) as { record_json: string; context_json: string } | undefined
      return row ? { record: JSON.parse(row.record_json), ...JSON.parse(row.context_json) } : undefined
    },

    saveCombatAttack({ record, ...context }) {
      sqlite.prepare('UPDATE combat_attacks SET record_json = ?, context_json = ? WHERE id = ? AND session_id = ?').run(JSON.stringify(record), JSON.stringify(context), record.id, record.sessionId)
    },

    insertEncounterAction({ record, ...context }) {
      const result = sqlite.prepare('INSERT INTO encounter_actions (session_id, record_json, context_json) VALUES (?, ?, ?)').run(record.sessionId, JSON.stringify(record), JSON.stringify(context))
      const saved = { ...record, id: Number(result.lastInsertRowid) }
      sqlite.prepare('UPDATE encounter_actions SET record_json = ? WHERE id = ?').run(JSON.stringify(saved), saved.id)
      return saved
    },

    getStoredEncounterAction(id, sessionId) {
      const row = sqlite.prepare('SELECT record_json, context_json FROM encounter_actions WHERE id = ? AND session_id = ?').get(id, sessionId) as { record_json: string; context_json: string } | undefined
      return row ? { record: JSON.parse(row.record_json), ...JSON.parse(row.context_json) } : undefined
    },

    syncTemplateActions(type, slug, actions) {
      // combat keeps a copy of each stat block; features edited mid-fight must reach that copy or their rules never fire
      const set = actions === undefined ? "json_remove(COL, '$.actions')" : "json_set(COL, '$.actions', json(@actions))"
      const params = { slug, actions: actions === undefined ? null : JSON.stringify(actions) }
      const open = "session_id IN (SELECT id FROM sessions WHERE phase != 'finished')"
      const npc = type === 'npc' ? "source_type = 'npc'" : "(source_type IS NULL OR source_type != 'npc')"
      sqlite.transaction(() => {
        if (type !== 'environment') {
          sqlite.prepare(`UPDATE combatants SET stat_block_json = ${set.replace('COL', 'stat_block_json')} WHERE source_slug = @slug AND stat_block_json IS NOT NULL AND is_player = 0 AND ${npc} AND ${open}`).run(params)
        }
        const refType = type === 'environment' ? "reference_type = 'environment'" : `reference_type = 'adversary' AND ${npc}`
        sqlite.prepare(`UPDATE session_references SET stat_block = ${set.replace('COL', 'stat_block')} WHERE source_entity_slug = @slug AND stat_block IS NOT NULL AND ${refType} AND ${open}`).run(params)
      })()
    },

    listStoredEncounterActions(sessionId) {
      const rows = sqlite.prepare('SELECT record_json, context_json FROM encounter_actions WHERE session_id = ?').all(sessionId) as Array<{ record_json: string; context_json: string }>
      return rows.map(row => ({ record: JSON.parse(row.record_json), ...JSON.parse(row.context_json) }))
    },

    saveEncounterAction({ record, ...context }) {
      sqlite.prepare('UPDATE encounter_actions SET record_json = ?, context_json = ? WHERE id = ? AND session_id = ?').run(JSON.stringify(record), JSON.stringify(context), record.id, record.sessionId)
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

    deleteSession(id) {
      // Clear every table whose FK to sessions doesn't cascade. Read from the DB itself, since
      // older campaign DBs keep legacy tables and pre-cascade definitions (CREATE IF NOT EXISTS never updates them).
      const blocking = sqlite.prepare(`
        SELECT m.name AS tbl, f."from" AS col FROM sqlite_master m, pragma_foreign_key_list(m.name) f
        WHERE m.type = 'table' AND f."table" = 'sessions' AND f.on_delete NOT IN ('CASCADE', 'SET NULL')
      `).all() as { tbl: string; col: string }[]
      sqlite.transaction(() => {
        for (const { tbl, col } of blocking) sqlite.prepare(`DELETE FROM "${tbl}" WHERE "${col}" = ?`).run(id)
        sqlite.prepare('DELETE FROM sessions WHERE id = ?').run(id)
      })()
    },

    markSessionPrep(id, mode) {
      if (!Number.isSafeInteger(id) || id <= 0) throw createError({ statusCode: 400, statusMessage: 'Invalid sessionId' })
      if (mode !== undefined && mode !== 'preserve' && mode !== 'reset') throw createError({ statusCode: 400, statusMessage: 'Invalid mode; choose preserve or reset' })
      return sqlite.transaction(() => {
        const session = db.getSession(id)
        if (!session) throw createError({ statusCode: 404, statusMessage: 'Session not found' })
        if (session.phase !== 'ready' && session.phase !== 'run') throw createError({ statusCode: 409, statusMessage: 'Only ready or running sessions can return to prep' })
        if (session.phase === 'run' && mode === undefined) throw createError({ statusCode: 400, statusMessage: 'Running sessions require an explicit preserve or reset mode' })
        if (session.phase === 'ready' && mode === 'reset') throw createError({ statusCode: 400, statusMessage: 'Reset is only available for running sessions' })
        if (mode === 'reset') {
          const attacks = sqlite.prepare('SELECT context_json FROM combat_attacks WHERE session_id = ?').all(id) as Array<{ context_json: string }>
          const actions = sqlite.prepare('SELECT context_json FROM encounter_actions WHERE session_id = ?').all(id) as Array<{ context_json: string }>
          if ([...attacks, ...actions].some(row => { const context = JSON.parse(row.context_json); return context.pendingPc != null || context.pendingPcs?.length > 0 })) {
            throw createError({ statusCode: 409, statusMessage: 'Resolve pending PC vault synchronization: retry Apply successfully before resetting this session' })
          }
          sqlite.prepare('DELETE FROM follow_ups WHERE timeline_event_id IN (SELECT id FROM timeline_events WHERE session_id = ?)').run(id)
          sqlite.prepare('DELETE FROM timeline_events WHERE session_id = ?').run(id)
          sqlite.prepare('DELETE FROM combat_attacks WHERE session_id = ?').run(id)
          sqlite.prepare('DELETE FROM encounter_actions WHERE session_id = ?').run(id)
          sqlite.prepare('DELETE FROM death_moves WHERE session_id = ?').run(id)
          sqlite.prepare('DELETE FROM combatants WHERE session_id = ?').run(id)
          sqlite.prepare('DELETE FROM session_beat_usage WHERE session_id = ?').run(id)
          sqlite.prepare('DELETE FROM spotlight_history WHERE session_id = ?').run(id)
          sqlite.prepare('DELETE FROM session_recap WHERE session_id = ?').run(id)
          // Keep the generation monotonic so discarded combat drafts cannot become current again.
          sqlite.prepare('UPDATE combat_state SET active = 0, round = 1, turn_index = 0, hope = 0, generation = generation + 1, environment_reference_ids_json = NULL WHERE session_id = ?').run(id)
          sqlite.prepare('UPDATE sessions SET active_scene_slug = NULL, run_started_at = NULL WHERE id = ?').run(id)
        }
        sqlite.prepare("UPDATE sessions SET phase = 'prep' WHERE id = ?").run(id)
        return db.getSession(id)!
      })()
    },

    startSession(id) {
      return sqlite.transaction(() => {
        if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid sessionId')
        const session = db.getSession(id)
        if (!session) throw new Error('Session not found')
        if (session.phase !== 'prep' && session.phase !== 'ready') throw new Error('Session must be in prep or ready phase to start')
        const running = sqlite.prepare("SELECT id FROM sessions WHERE phase = 'run'").get()
        if (running) throw new Error('A session is already running')
        const { maxNum } = sqlite.prepare(
          'SELECT COALESCE(MAX(session_number), 0) as maxNum FROM sessions'
        ).get() as { maxNum: number }
        sqlite.prepare(
          "UPDATE sessions SET phase = 'run', run_started_at = COALESCE(run_started_at, datetime('now')), session_number = COALESCE(session_number, ?) WHERE id = ?"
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

    addCombatant(sessionId, { name, maxHp, currentHp, maxStress, currentStress, armorSlots, armorSlotsUsed, conditions, notes, isPlayer, evasion, thresholdMajor, thresholdSevere, pcSlug, sourceSlug, sourceType, currentHope, statBlock, features }) {
      const stmt = sqlite.prepare('INSERT INTO combatants (session_id, name, initiative, max_hp, current_hp, max_stress, current_stress, armor_slots, armor_slots_used, conditions, notes, is_player, evasion, threshold_major, threshold_severe, pc_slug, source_slug, source_type, current_hope) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      const result = stmt.run(sessionId, name, maxHp, currentHp, maxStress ?? 0, currentStress ?? 0, armorSlots ?? 0, armorSlotsUsed ?? 0, conditions ?? '', notes ?? '', isPlayer ? 1 : 0, evasion ?? 0, thresholdMajor ?? 0, thresholdSevere ?? 0, pcSlug ?? null, sourceSlug ?? null, sourceType === 'npc' ? 'npc' : null, clampInt(currentHope ?? 0, 0, 6))
      if (statBlock !== undefined || features !== undefined) {
        sqlite.prepare('UPDATE combatants SET stat_block_json = ?, features = ? WHERE id = ?').run(statBlock === undefined ? null : JSON.stringify(statBlock), features ?? null, result.lastInsertRowid)
      }
      return mapCombatant(sqlite.prepare('SELECT * FROM combatants WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getCombatants(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM combatants WHERE session_id = ? ORDER BY is_player DESC, name ASC, id ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapCombatant)
    },

    getCombatant(id) {
      const row = sqlite.prepare('SELECT * FROM combatants WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapCombatant(row) : undefined
    },

    getActivePcCombatant(pcSlug) {
      const row = sqlite.prepare(
        `SELECT c.* FROM combatants c
         JOIN combat_state cs ON c.session_id = cs.session_id
         JOIN sessions s ON s.id = c.session_id
         WHERE cs.active = 1 AND c.pc_slug = ?
         ORDER BY CASE WHEN s.phase = 'run' THEN 0 ELSE 1 END, c.id DESC LIMIT 1`
      ).get(pcSlug) as Record<string, unknown> | undefined
      return row ? mapCombatant(row) : undefined
    },

    updateCombatant(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.currentHp !== undefined) { sets.push('current_hp = ?'); values.push(updates.currentHp) }
      if (updates.currentStress !== undefined) { sets.push('current_stress = ?'); values.push(updates.currentStress) }
      if (updates.armorSlotsUsed !== undefined) { sets.push('armor_slots_used = ?'); values.push(updates.armorSlotsUsed) }
      if (updates.conditions !== undefined) { sets.push('conditions = ?'); values.push(updates.conditions) }
      if (updates.currentHope !== undefined) { sets.push('current_hope = ?'); values.push(clampInt(updates.currentHope, 0, 6)) }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE combatants SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    setCombatantPosition(id, x, y) {
      // null x clears both (back in the tray); otherwise both clamp to the 0..1 map.
      const pos = x === null ? [null, null] : [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y ?? 0))]
      sqlite.prepare('UPDATE combatants SET map_x = ?, map_y = ? WHERE id = ?').run(pos[0], pos[1], id)
    },

    removeCombatant(id) {
      sqlite.prepare('DELETE FROM combatants WHERE id = ?').run(id)
    },

    listMapTokens(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM session_map_tokens WHERE session_id = ? ORDER BY id ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapSessionMapToken)
    },

    getMapToken(id) {
      const row = sqlite.prepare('SELECT * FROM session_map_tokens WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapSessionMapToken(row) : undefined
    },

    addMapToken(sessionId, input) {
      const pos = input.mapX === null || input.mapX === undefined
        ? [null, null]
        : [Math.min(1, Math.max(0, input.mapX)), Math.min(1, Math.max(0, input.mapY ?? 0))]
      const res = sqlite.prepare(
        'INSERT INTO session_map_tokens (session_id, entity_type, entity_slug, label, map_x, map_y) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(sessionId, input.entityType ?? 'npc', input.entitySlug, input.label, pos[0], pos[1])
      return db.getMapToken(Number(res.lastInsertRowid))!
    },

    setMapTokenPosition(id, x, y) {
      const pos = x === null ? [null, null] : [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y ?? 0))]
      sqlite.prepare('UPDATE session_map_tokens SET map_x = ?, map_y = ? WHERE id = ?').run(pos[0], pos[1], id)
    },

    deleteMapToken(id) {
      sqlite.prepare('DELETE FROM session_map_tokens WHERE id = ?').run(id)
    },

    clearMapTokens(sessionId) {
      sqlite.prepare('DELETE FROM session_map_tokens WHERE session_id = ?').run(sessionId)
    },

    syncPcCombatant(pcSlug, data) {
      const existing = db.getActivePcCombatant(pcSlug)
      if (!existing) return null
      const row = sqlite.prepare('SELECT * FROM combatants WHERE id = ?').get(existing.id) as Record<string, unknown>
      const sets: string[] = []
      const values: unknown[] = []
      if (data.maxHp !== undefined) { sets.push('max_hp = ?'); values.push(data.maxHp) }
      if (data.maxStress !== undefined) { sets.push('max_stress = ?'); values.push(data.maxStress) }
      if (data.armorSlots !== undefined) { sets.push('armor_slots = ?'); values.push(data.armorSlots) }
      if (data.evasion !== undefined) { sets.push('evasion = ?'); values.push(data.evasion) }
      if (data.thresholdMajor !== undefined) { sets.push('threshold_major = ?'); values.push(data.thresholdMajor) }
      if (data.thresholdSevere !== undefined) { sets.push('threshold_severe = ?'); values.push(data.thresholdSevere) }
      if (data.currentHope !== undefined) { sets.push('current_hope = ?'); values.push(clampInt(data.currentHope, 0, 6)) }
      if (sets.length === 0) return mapCombatant(row)
      values.push(row.id)
      sqlite.prepare(`UPDATE combatants SET ${sets.join(', ')} WHERE id = ?`).run(...values)
      return mapCombatant(sqlite.prepare('SELECT * FROM combatants WHERE id = ?').get(row.id) as Record<string, unknown>)
    },

    ensureCombatState(sessionId, initialFear = 0) {
      const campaign = sqlite.prepare('SELECT fear FROM daggerheart_campaign_state WHERE id = 1').get() as { fear: number } | undefined
      const fear = campaign ? clampInt(campaign.fear, 0, 12) : clampInt(initialFear, 0, 12)
      if (!campaign) {
        sqlite.prepare('INSERT INTO daggerheart_campaign_state (id, fear) VALUES (1, ?)').run(fear)
      }
      sqlite.prepare('INSERT OR IGNORE INTO combat_state (session_id, round, turn_index, active, fear, hope) VALUES (?, 1, 0, 0, ?, 0)').run(sessionId, fear)
      sqlite.prepare('UPDATE combat_state SET fear = ? WHERE session_id = ?').run(fear, sessionId)
    },

    startCombat(sessionId) {
      db.ensureCombatState(sessionId)
      sqlite.prepare('UPDATE combat_state SET active = 1, round = 1, turn_index = 0, generation = generation + 1, environment_reference_ids_json = NULL WHERE session_id = ?').run(sessionId)
      // PCs persist across combats; their old positions belong to the previous scene's map.
      sqlite.prepare('UPDATE combatants SET map_x = NULL, map_y = NULL WHERE session_id = ?').run(sessionId)
      sqlite.prepare('DELETE FROM session_map_tokens WHERE session_id = ?').run(sessionId)
    },

    setCombatEnvironmentReferences(sessionId, referenceIds) {
      sqlite.prepare('UPDATE combat_state SET environment_reference_ids_json = ? WHERE session_id = ?').run(JSON.stringify(referenceIds), sessionId)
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
        ...(row.environment_reference_ids_json
          ? { environmentReferenceIds: JSON.parse(row.environment_reference_ids_json as string) as number[] }
          : {}),
      }
    },

    updateFearHope(sessionId, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.fear !== undefined) {
        const fear = clampInt(updates.fear, 0, 12)
        sets.push('fear = ?')
        values.push(fear)
        sqlite.prepare(`
          INSERT INTO daggerheart_campaign_state (id, fear) VALUES (1, ?)
          ON CONFLICT(id) DO UPDATE SET fear = excluded.fear, updated_at = datetime('now')
        `).run(fear)
        sqlite.prepare('UPDATE combat_state SET fear = ?').run(fear)
      }
      if (updates.hope !== undefined) { sets.push('hope = ?'); values.push(updates.hope) }
      if (updates.round !== undefined) { sets.push('round = ?'); values.push(updates.round) }
      if (sets.length === 0) return
      values.push(sessionId)
      sqlite.prepare(`UPDATE combat_state SET ${sets.join(', ')} WHERE session_id = ?`).run(...values)
    },

    getCampaignFear() {
      const row = sqlite.prepare('SELECT fear FROM daggerheart_campaign_state WHERE id = 1').get() as { fear: number } | undefined
      return row?.fear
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

    addTimelineEvent(sessionId, { eventType, content, entityRef, beatId, noteKind, sceneSlug, metadata, insertBeforeEventId }) {
      const insert = sqlite.transaction(() => {
        let sortOrder: number
        let createdAt: string | undefined
        if (insertBeforeEventId !== undefined) {
          const target = sqlite.prepare('SELECT sort_order, created_at FROM timeline_events WHERE id = ? AND session_id = ?')
            .get(insertBeforeEventId, sessionId) as { sort_order: number; created_at: string } | undefined
          if (!target) throw new Error(`Timeline insertion target not found: ${insertBeforeEventId}`)
          sortOrder = target.sort_order
          createdAt = target.created_at
          sqlite.prepare('UPDATE timeline_events SET sort_order = sort_order + 1 WHERE session_id = ? AND sort_order >= ?')
            .run(sessionId, sortOrder)
        } else {
          const row = sqlite.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS sort_order FROM timeline_events WHERE session_id = ?')
            .get(sessionId) as { sort_order: number }
          sortOrder = row.sort_order
        }

        const result = sqlite.prepare(`
          INSERT INTO timeline_events (session_id, event_type, content, entity_ref, beat_id, note_kind, scene_slug, metadata_json, sort_order, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
        `).run(sessionId, eventType, content, entityRef ?? null, beatId ?? null, noteKind ?? null, sceneSlug ?? null, metadata ? JSON.stringify(metadata) : null, sortOrder, createdAt ?? null)
        return result.lastInsertRowid
      })
      const eventId = insert()
      return mapTimelineEvent(sqlite.prepare(`
        SELECT te.*, f.id AS follow_up_id
        FROM timeline_events te LEFT JOIN follow_ups f ON f.timeline_event_id = te.id
        WHERE te.id = ?
      `).get(eventId) as Record<string, unknown>)
    },

    getTimelineEvents(sessionId) {
      const rows = sqlite.prepare(`
        SELECT te.*, f.id AS follow_up_id
        FROM timeline_events te LEFT JOIN follow_ups f ON f.timeline_event_id = te.id
        WHERE te.session_id = ?
          AND te.event_type NOT IN ('combatant_changed', 'condition_changed', 'fear_changed', 'combat_round')
        ORDER BY te.sort_order ASC, te.id ASC
      `).all(sessionId) as Record<string, unknown>[]
      // HP/Stress/Fear/condition/round lines from before they stopped being logged are table tracking, not story
      return rows.map(mapTimelineEvent)
    },

    reorderTimelineEvents(sessionId, orderedIds) {
      const reorder = sqlite.transaction(() => {
        const update = sqlite.prepare('UPDATE timeline_events SET sort_order = ? WHERE id = ? AND session_id = ?')
        orderedIds.forEach((id, index) => update.run(index, id, sessionId))
      })
      reorder()
    },

    getTimelineEvent(id) {
      const row = sqlite.prepare(`
        SELECT te.*, f.id AS follow_up_id
        FROM timeline_events te LEFT JOIN follow_ups f ON f.timeline_event_id = te.id
        WHERE te.id = ?
      `).get(id) as Record<string, unknown> | undefined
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
      if (updates.content !== undefined) {
        sets.push('content = ?')
        values.push(updates.content)
      }
      if ('metadata' in updates) {
        sets.push('metadata_json = ?')
        values.push(updates.metadata ? JSON.stringify(updates.metadata) : null)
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

    createFollowUp(sessionId, { timelineEventId, kind, content, sceneSlug }) {
      const result = sqlite.prepare(
        'INSERT INTO follow_ups (session_id, timeline_event_id, kind, content, scene_slug) VALUES (?, ?, ?, ?, ?)'
      ).run(sessionId, timelineEventId ?? null, kind, content, sceneSlug ?? null)
      return mapFollowUp(sqlite.prepare('SELECT * FROM follow_ups WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getFollowUp(id) {
      const row = sqlite.prepare('SELECT * FROM follow_ups WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapFollowUp(row) : undefined
    },

    listFollowUps(input = {}) {
      const conditions: string[] = []
      const values: unknown[] = []
      if (input.sessionId !== undefined) {
        conditions.push('session_id = ?')
        values.push(input.sessionId)
      }
      if (input.statuses?.length) {
        conditions.push(`status IN (${input.statuses.map(() => '?').join(', ')})`)
        values.push(...input.statuses)
      }
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
      const rows = sqlite.prepare(`SELECT * FROM follow_ups ${where} ORDER BY created_at ASC, id ASC`).all(...values) as Record<string, unknown>[]
      return rows.map(mapFollowUp)
    },

    updateFollowUp(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.status !== undefined) { sets.push('status = ?'); values.push(updates.status) }
      if ('threadId' in updates) { sets.push('thread_id = ?'); values.push(updates.threadId ?? null) }
      if ('resolutionNote' in updates) { sets.push('resolution_note = ?'); values.push(updates.resolutionNote ?? null) }
      if (sets.length) {
        sets.push("updated_at = datetime('now')")
        values.push(id)
        sqlite.prepare(`UPDATE follow_ups SET ${sets.join(', ')} WHERE id = ?`).run(...values)
      }
      const updated = db.getFollowUp(id)
      if (!updated) throw new Error('Follow-up not found')
      return updated
    },

    createCountdown(sessionId, { label, type, scope, current, max, sceneSlug, createFollowUp }) {
      const safeMax = Math.max(1, Math.trunc(max))
      const safeCurrent = clampInt(current ?? safeMax, 0, safeMax)
      const storedSessionId = scope === 'campaign' ? null : sessionId
      const storedScene = scope === 'scene' ? sceneSlug ?? db.getActiveSceneSlug(sessionId) : null
      const result = sqlite.prepare(`
        INSERT INTO countdowns (session_id, scene_slug, scope, label, type, current, max, create_follow_up)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(storedSessionId, storedScene, scope, label, type, safeCurrent, safeMax, createFollowUp ? 1 : 0)
      return mapCountdown(sqlite.prepare('SELECT * FROM countdowns WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getCountdown(id) {
      const row = sqlite.prepare('SELECT * FROM countdowns WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapCountdown(row) : undefined
    },

    listCountdowns(sessionId, activeSceneSlug) {
      const rows = sqlite.prepare(`
        SELECT * FROM countdowns
        WHERE active = 1 AND (
          scope = 'campaign'
          OR (scope = 'session' AND session_id = ?)
          OR (scope = 'scene' AND session_id = ? AND scene_slug = ?)
        )
        ORDER BY scope ASC, created_at ASC, id ASC
      `).all(sessionId, sessionId, activeSceneSlug ?? null) as Record<string, unknown>[]
      return rows.map(mapCountdown)
    },

    tickCountdown(id, amount = 1) {
      const countdown = db.getCountdown(id)
      if (!countdown) throw new Error('Countdown not found')
      if (countdown.current === 0) return { countdown, completed: false }
      const step = Math.max(1, Math.abs(Math.trunc(amount)))
      const raw = countdown.current - step
      const completed = raw <= 0
      let max = countdown.max
      let current = Math.max(0, raw)
      let completedCount = countdown.completedCount
      if (completed) {
        completedCount++
        if (countdown.type === 'looping') {
          current = max
        } else if (countdown.type === 'increasing') {
          max++
          current = max
        } else if (countdown.type === 'decreasing') {
          max = Math.max(0, max - 1)
          current = max
        }
      }
      sqlite.prepare(`
        UPDATE countdowns
        SET current = ?, max = ?, completed_count = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(current, max, completedCount, id)
      return { countdown: db.getCountdown(id)!, completed }
    },

    resetCountdown(id) {
      const countdown = db.getCountdown(id)
      if (!countdown) throw new Error('Countdown not found')
      const current = countdown.max
      sqlite.prepare("UPDATE countdowns SET current = ?, updated_at = datetime('now') WHERE id = ?").run(current, id)
      return db.getCountdown(id)!
    },

    updateCountdown(id, updates) {
      const countdown = db.getCountdown(id)
      if (!countdown) throw new Error('Countdown not found')
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.label !== undefined) { sets.push('label = ?'); values.push(updates.label) }
      if (updates.max !== undefined) {
        const max = Math.max(1, Math.trunc(updates.max))
        sets.push('max = ?')
        values.push(max)
        if (updates.current === undefined && countdown.current > max) {
          sets.push('current = ?')
          values.push(max)
        }
      }
      if (updates.current !== undefined) { sets.push('current = ?'); values.push(clampInt(updates.current, 0, updates.max ?? countdown.max)) }
      if (updates.active !== undefined) { sets.push('active = ?'); values.push(updates.active ? 1 : 0) }
      if (updates.tableVisibility !== undefined) { sets.push('table_visibility = ?'); values.push(updates.tableVisibility) }
      if (sets.length) {
        sets.push("updated_at = datetime('now')")
        values.push(id)
        sqlite.prepare(`UPDATE countdowns SET ${sets.join(', ')} WHERE id = ?`).run(...values)
      }
      return db.getCountdown(id)!
    },

    deleteCountdown(id) {
      sqlite.prepare('DELETE FROM countdowns WHERE id = ?').run(id)
    },

    getTableImage(type, ref) {
      // A scene shows its picked gallery image, else the first one.
      if (type === 'scene') {
        const images = db.listSceneImages(ref)
        return (images.find(i => i.shown) ?? images[0])?.filename ?? null
      }
      const row = sqlite.prepare('SELECT filename FROM table_images WHERE owner_type = ? AND owner_ref = ?').get(type, ref) as { filename: string } | undefined
      return row?.filename ?? null
    },

    setTableImage(type, ref, filename) {
      if (type === 'scene') { db.addSceneImage(ref, filename); return null }
      const previous = db.getTableImage(type, ref)
      sqlite.prepare('INSERT OR REPLACE INTO table_images (owner_type, owner_ref, filename, crop_json) VALUES (?, ?, ?, NULL)').run(type, ref, filename)
      return previous
    },

    clearTableImage(type, ref) {
      const previous = db.getTableImage(type, ref)
      sqlite.prepare('DELETE FROM table_images WHERE owner_type = ? AND owner_ref = ?').run(type, ref)
      // Removed art must not reappear on the TV when new art is uploaded later.
      sqlite.prepare('DELETE FROM table_reveals WHERE owner_type = ? AND owner_ref = ?').run(type, ref)
      return previous
    },

    getTableReveal(sessionId) {
      const row = sqlite.prepare('SELECT owner_type, owner_ref, label FROM table_reveals WHERE session_id = ?').get(sessionId) as { owner_type: TableReveal['ownerType']; owner_ref: string; label: string } | undefined
      return row ? { ownerType: row.owner_type, ownerRef: row.owner_ref, label: row.label } : null
    },

    setTableReveal(sessionId, { ownerType, ownerRef, label }) {
      sqlite.prepare('INSERT OR REPLACE INTO table_reveals (session_id, owner_type, owner_ref, label) VALUES (?, ?, ?, ?)').run(sessionId, ownerType, ownerRef, label)
    },

    clearTableReveal(sessionId) {
      sqlite.prepare('DELETE FROM table_reveals WHERE session_id = ?').run(sessionId)
    },

    getTableImageCrop(type, ref) {
      const row = sqlite.prepare('SELECT crop_json FROM table_images WHERE owner_type = ? AND owner_ref = ?').get(type, ref) as { crop_json: string | null } | undefined
      try { return row?.crop_json ? JSON.parse(row.crop_json) as TokenCrop : null } catch { return null } // a corrupt row must not break table state
    },

    listTokenImages(type) {
      return (sqlite.prepare('SELECT owner_ref, filename, crop_json FROM table_images WHERE owner_type = ?').all(type) as Array<{ owner_ref: string; filename: string; crop_json: string | null }>)
        .map(r => ({ ref: r.owner_ref, filename: r.filename, crop: db.getTableImageCrop(type, r.owner_ref) }))
    },

    setTableImageCrop(type, ref, crop) {
      sqlite.prepare('UPDATE table_images SET crop_json = ? WHERE owner_type = ? AND owner_ref = ?').run(crop ? JSON.stringify(crop) : null, type, ref)
    },

    listSceneCovers() {
      const rows = sqlite.prepare('SELECT scene_slug, filename, shown FROM scene_images ORDER BY scene_slug, position, id').all() as Array<{ scene_slug: string; filename: string; shown: number }>
      const covers = new Map<string, { filename: string; shown: boolean }>()
      for (const r of rows) {
        const cur = covers.get(r.scene_slug)
        if (!cur || (r.shown && !cur.shown)) covers.set(r.scene_slug, { filename: r.filename, shown: !!r.shown })
      }
      return [...covers].map(([ref, c]) => ({ ref, filename: c.filename }))
    },

    listSceneImages(sceneSlug) {
      return (sqlite.prepare('SELECT id, filename, position, shown FROM scene_images WHERE scene_slug = ? ORDER BY position, id').all(sceneSlug) as Array<Omit<SceneImage, 'shown'> & { shown: number }>)
        .map(r => ({ ...r, shown: !!r.shown }))
    },

    addSceneImage(sceneSlug, filename) {
      const { next } = sqlite.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM scene_images WHERE scene_slug = ?').get(sceneSlug) as { next: number }
      return Number(sqlite.prepare('INSERT INTO scene_images (scene_slug, filename, position) VALUES (?, ?, ?)').run(sceneSlug, filename, next).lastInsertRowid)
    },

    deleteSceneImage(sceneSlug, id) {
      const row = sqlite.prepare('SELECT filename FROM scene_images WHERE id = ? AND scene_slug = ?').get(id, sceneSlug) as { filename: string } | undefined
      if (!row) return null
      sqlite.prepare('DELETE FROM scene_images WHERE id = ?').run(id)
      return row.filename
    },

    updateSceneImageOrder(sceneSlug, ids) {
      const stmt = sqlite.prepare('UPDATE scene_images SET position = ? WHERE id = ? AND scene_slug = ?')
      sqlite.transaction(() => ids.forEach((id, i) => stmt.run(i, id, sceneSlug)))()
    },

    setShownSceneImage(sceneSlug, id) {
      sqlite.prepare('UPDATE scene_images SET shown = (id = ?) WHERE scene_slug = ?').run(id ?? -1, sceneSlug)
    },


    createWatchItem({ sourceSessionId, kind, label, entityType, entitySlug, threadId }) {
      const result = sqlite.prepare(`
        INSERT INTO session_watch_items (source_session_id, kind, label, entity_type, entity_slug, thread_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(sourceSessionId ?? null, kind, label, entityType ?? null, entitySlug ?? null, threadId ?? null)
      return mapWatchItem(sqlite.prepare('SELECT * FROM session_watch_items WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    listWatchItems(includeResolved = false) {
      const rows = sqlite.prepare(`
        SELECT * FROM session_watch_items
        ${includeResolved ? '' : 'WHERE resolved = 0'}
        ORDER BY created_at ASC, id ASC
      `).all() as Record<string, unknown>[]
      return rows.map(mapWatchItem)
    },

    resolveWatchItem(id) {
      sqlite.prepare('UPDATE session_watch_items SET resolved = 1 WHERE id = ?').run(id)
    },

    createSessionReference(sessionId, { referenceType, label, details, maxHp, maxStress, armorSlots, evasion, thresholdMajor, thresholdSevere, sourceEntitySlug, sourceType, sourceSceneSlug, statBlock }) {
      const safeMajor = Math.max(0, Math.trunc(thresholdMajor ?? 0))
      const safeSevere = Math.max(safeMajor, Math.trunc(thresholdSevere ?? 0))
      const result = sqlite.prepare(`
        INSERT INTO session_references (
          session_id, reference_type, label, details, max_hp, max_stress,
          armor_slots, evasion, threshold_major, threshold_severe,
          source_entity_slug, source_type, source_scene_slug, stat_block
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        sessionId, referenceType, label, details ?? null,
        Math.max(0, Math.trunc(maxHp ?? 0)),
        Math.max(0, Math.trunc(maxStress ?? 0)),
        Math.max(0, Math.trunc(armorSlots ?? 0)),
        Math.max(0, Math.trunc(evasion ?? 0)),
        safeMajor, safeSevere,
        sourceEntitySlug ?? null, sourceType === 'npc' ? 'npc' : null, sourceSceneSlug ?? null, statBlock ? JSON.stringify(statBlock) : null,
      )
      return mapSessionReference(sqlite.prepare('SELECT * FROM session_references WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    importSessionReferences(sessionId, inputs, sceneSlug) {
      return sqlite.transaction(() => {
        const existing = sceneSlug
          ? this.listSessionReferences(sessionId).filter(reference => reference.sourceSceneSlug === sceneSlug)
          : []
        const seen = new Map<string, number>()
        return inputs.map(input => {
          const key = `${input.referenceType}:${input.sourceType ?? 'adversary'}:${input.sourceEntitySlug}`
          const index = seen.get(key) ?? 0
          seen.set(key, index + 1)
          const previous = existing.filter(reference => reference.referenceType === input.referenceType && reference.sourceType === (input.sourceType ?? 'adversary') && reference.sourceEntitySlug === input.sourceEntitySlug)[index]
          return previous ?? this.createSessionReference(sessionId, input)
        })
      })()
    },

    listSessionReferences(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM session_references WHERE session_id = ? ORDER BY created_at ASC, id ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapSessionReference)
    },

    deleteSessionReference(id) {
      sqlite.prepare('DELETE FROM session_references WHERE id = ?').run(id)
    },

    recordDeathMove(sessionId, { combatantId, combatantName, move, outcome, scar, retired }) {
      const result = sqlite.prepare(`
        INSERT INTO death_moves (session_id, combatant_id, combatant_name, move, outcome, scar, retired)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(sessionId, combatantId ?? null, combatantName, move, outcome ?? null, scar ?? null, retired ? 1 : 0)
      return mapDeathMove(sqlite.prepare('SELECT * FROM death_moves WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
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

    getSceneBeat(id) {
      const row = sqlite.prepare('SELECT * FROM scene_beats WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapSceneBeat(row) : undefined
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
      // Fractions belong to the old scene's map: a different scene mid-combat sends every token back to the tray.
      const previous = (sqlite.prepare('SELECT active_scene_slug AS slug FROM sessions WHERE id = ?').get(sessionId) as { slug: string | null } | undefined)?.slug ?? null
      if (previous !== slug && db.getCombatState(sessionId)?.active) {
        sqlite.prepare('UPDATE combatants SET map_x = NULL, map_y = NULL WHERE session_id = ?').run(sessionId)
      }
      sqlite.prepare('UPDATE sessions SET active_scene_slug = ? WHERE id = ?').run(slug, sessionId)
      // Each time a scene starts, the table opens on its first image again.
      if (slug) db.setShownSceneImage(slug, null)
    },

    getSessionRecap(sessionId) {
      const row = sqlite.prepare('SELECT * FROM session_recap WHERE session_id = ?').get(sessionId) as Record<string, unknown> | undefined
      return row ? mapSessionRecap(row) : undefined
    },

    upsertSessionRecap(sessionId, updates) {
      const existing = sqlite.prepare('SELECT session_id FROM session_recap WHERE session_id = ?').get(sessionId)
      if (!existing) {
        sqlite.prepare('INSERT INTO session_recap (session_id, player_recap, state_snapshot, current_step, completed_steps_json) VALUES (?, ?, ?, ?, ?)').run(
          sessionId,
          updates.playerRecap ?? null,
          updates.stateSnapshot ?? null,
          updates.currentStep ?? 'timeline',
          JSON.stringify(updates.completedSteps ?? []),
        )
      } else {
        const sets: string[] = []
        const values: unknown[] = []
        if ('playerRecap' in updates) { sets.push('player_recap = ?'); values.push(updates.playerRecap ?? null) }
        if ('stateSnapshot' in updates) { sets.push('state_snapshot = ?'); values.push(updates.stateSnapshot ?? null) }
        if ('currentStep' in updates) { sets.push('current_step = ?'); values.push(updates.currentStep) }
        if ('completedSteps' in updates) { sets.push('completed_steps_json = ?'); values.push(JSON.stringify(updates.completedSteps ?? [])) }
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
