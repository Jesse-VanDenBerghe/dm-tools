import type { EncounterAction } from './encounterActions'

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

export const COUNTDOWN_TYPES = ['standard', 'dynamic', 'long-term', 'looping', 'increasing', 'decreasing'] as const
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

export const ADVERSARY_ROLES = ['bruiser', 'horde', 'leader', 'minion', 'ranged', 'skulk', 'solo', 'standard', 'support'] as const
export const ENVIRONMENT_TYPES = ['traversal', 'exploration', 'social', 'event'] as const
export const ATTACK_RANGES = ['melee', 'very close', 'close', 'far', 'very far'] as const
export const ENCOUNTER_ENTITY_TYPES = ['adversary', 'environment'] as const
export type EncounterEntityType = typeof ENCOUNTER_ENTITY_TYPES[number]
export type SessionReferenceType = EncounterEntityType

export interface AdversaryFrontmatter extends Record<string, unknown> {
  actions?: EncounterAction[]
  name: string
  slug: string
  tier: number
  role: typeof ADVERSARY_ROLES[number]
  difficulty: number
  maxHp: number
  maxStress: number
  thresholdMajor: number
  thresholdSevere: number
  attackModifier: number
  attackName: string
  attackRange: typeof ATTACK_RANGES[number]
  attackDamage: string
  attackDamageType: 'physical' | 'magic'
  attackFearCost?: number
  motivesTactics: string
  experiences: string
  status?: string
  tags?: string[]
}

export interface EnvironmentFrontmatter extends Record<string, unknown> {
  actions?: EncounterAction[]
  name: string
  slug: string
  tier: number
  environmentType: typeof ENVIRONMENT_TYPES[number]
  difficulty: number
  impulses: string
  potentialAdversaries: string
  status?: string
  tags?: string[]
}

export interface SceneAdversaryAttachment {
  slug: string
  count: number
  /** Absent means a library adversary; 'npc' reads the stat block from the NPC note. */
  type?: 'npc'
}

export interface SceneEncounterAttachments {
  adversaries?: SceneAdversaryAttachment[]
  environments?: string[]
}

export interface SessionReferenceInput {
  referenceType: SessionReferenceType
  label: string
  details?: string | null
  maxHp?: number
  maxStress?: number
  armorSlots?: number
  evasion?: number
  thresholdMajor?: number
  thresholdSevere?: number
  sourceEntitySlug?: string | null
  sourceType?: 'adversary' | 'npc' | null
  sourceSceneSlug?: string | null
  statBlock?: Record<string, unknown> | null
}

export interface AdversaryInput {
  name: string
  maxHp: number
  maxStress: number
  armorSlots: number
  evasion: number
  thresholdMajor: number
  thresholdSevere: number
  notes: string
}

export interface SessionReference {
  id: number
  sessionId: number
  referenceType: SessionReferenceType
  label: string
  details: string | null
  maxHp: number
  maxStress: number
  armorSlots: number
  evasion: number
  thresholdMajor: number
  thresholdSevere: number
  sourceEntitySlug: string | null
  sourceType?: 'adversary' | 'npc'
  sourceSceneSlug: string | null
  statBlock: Record<string, unknown> | null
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
  references: SessionReference[]
}

export interface DamageResolution {
  tier: 'none' | 'minor' | 'major' | 'severe'
  hpLoss: number
  stressApplied: number
  stressOverflow: number
  armorUsed: boolean
}
