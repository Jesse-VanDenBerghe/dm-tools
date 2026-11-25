import type { CombatAttackParticipant, CombatDiceRoll } from './combat'
import type { DamageResolution } from './daggerheart'

export const ENCOUNTER_ACTION_TYPES = ['attack', 'action', 'reaction', 'passive'] as const

export interface EncounterAction {
  id: string
  name: string
  type: typeof ENCOUNTER_ACTION_TYPES[number]
  fearCost: number
  description: string
  trigger: string
  modifier?: number
  damage?: string
  damageType?: 'physical' | 'magic'
  range?: string
}

export type EncounterActionSource =
  | { kind: 'adversary'; combatantId: number }
  | { kind: 'environment'; referenceId: number }

export interface EncounterActionInput {
  sessionId: number
  source: EncounterActionSource
  actionId: string
  targetId?: number
  advantage?: 'normal' | 'advantage' | 'disadvantage'
}

export interface EncounterActionRecord {
  id: number
  sessionId: number
  status: 'pending' | 'applied'
  source: EncounterActionSource
  sourceName: string
  action: EncounterAction
  target: CombatAttackParticipant | null
  attack: CombatDiceRoll | null
  damage: CombatDiceRoll | null
  hit: boolean | null
  resolution: DamageResolution | null
  after: CombatAttackParticipant | null
  useArmor: boolean
  fearBefore: number | null
  fearAfter: number | null
  sceneSlug: string | null
  createdAt: string
  appliedAt: string | null
  timelineEventId: number | null
  pcSyncPending?: boolean
}
