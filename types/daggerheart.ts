export const QUICK_NOTE_KINDS = ['note', 'consequence', 'reveal', 'promise', 'ruling', 'loot', 'thread'] as const
export type QuickNoteKind = typeof QUICK_NOTE_KINDS[number]

export const FOLLOW_UP_STATUSES = ['open', 'resolved', 'thread', 'world', 'deferred'] as const
export type FollowUpStatus = typeof FOLLOW_UP_STATUSES[number]

export interface FollowUp {
  id: number
  sessionId: number
  timelineEventId: number | null
  kind: QuickNoteKind
  content: string
  status: FollowUpStatus
  sceneSlug: string | null
  threadId: number | null
  resolutionNote: string | null
  createdAt: string
  updatedAt: string
}

export const COUNTDOWN_TYPES = ['standard', 'dynamic', 'looping', 'increasing', 'decreasing'] as const
export type CountdownType = typeof COUNTDOWN_TYPES[number]
export type CountdownScope = 'session' | 'campaign' | 'scene'
export const TABLE_VISIBILITIES = ['hidden', 'mystery', 'shown'] as const
export type TableVisibility = typeof TABLE_VISIBILITIES[number]

export interface Countdown {
  id: number
  sessionId: number | null
  sceneSlug: string | null
  scope: CountdownScope
  label: string
  type: CountdownType
  current: number
  max: number
  createFollowUp: boolean
  completedCount: number
  active: boolean
  tableVisibility: TableVisibility
  createdAt: string
  updatedAt: string
}

export type SpotlightActorType = 'pc' | 'adversary' | 'gm'

export interface SpotlightEntry {
  id: number
  sessionId: number
  actorType: SpotlightActorType
  actorRef: string | null
  actorName: string
  createdAt: string
}

export type WatchItemKind = 'reminder' | 'entity' | 'thread'

export interface SessionWatchItem {
  id: number
  sourceSessionId: number | null
  kind: WatchItemKind
  label: string
  entityType: string | null
  entitySlug: string | null
  threadId: number | null
  resolved: boolean
  createdAt: string
}

export type SessionReferenceType = 'adversary' | 'environment'

export interface SessionReference {
  id: number
  sessionId: number
  referenceType: SessionReferenceType
  label: string
  details: string | null
  createdAt: string
}

export type DeathMoveType = 'blaze_of_glory' | 'avoid_death' | 'risk_it_all'

export interface DeathMoveRecord {
  id: number
  sessionId: number
  combatantId: number | null
  combatantName: string
  move: DeathMoveType
  outcome: string | null
  scar: string | null
  retired: boolean
  createdAt: string
}

export interface DaggerheartAssistState {
  followUps: FollowUp[]
  countdowns: Countdown[]
  watchItems: SessionWatchItem[]
  spotlight: SpotlightEntry[]
  references: SessionReference[]
}

export interface DamageResolution {
  tier: 'none' | 'minor' | 'major' | 'severe'
  hpLoss: number
  stressApplied: number
  stressOverflow: number
  armorUsed: boolean
}
