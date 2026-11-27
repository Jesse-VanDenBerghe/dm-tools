import type { DamageResolution } from './daggerheart'

export interface CombatAttackAction {
  id: string
  name: string
  modifier: number
  damage: string
  damageType: string
  range: string
  fearCost?: number
}

export interface CombatProfile {
  combatantId: number
  actions: CombatAttackAction[]
  features: string
  statBlock: Record<string, unknown> | null
  /** applied uses per feature id in the current fight */
  usage?: Record<string, number>
}

export interface CombatAttackParticipant {
  id: number
  name: string
  isPlayer: boolean
  evasion: number
  thresholdMajor: number
  thresholdSevere: number
  currentHp: number
  currentStress: number
  maxStress: number
  armorSlots: number
  armorSlotsUsed: number
  conditions: string
}

export interface CombatDiceRoll {
  expression: string
  dice: Array<{ sides: number; values: number[] }>
  modifier: number
  total: number
  critical: boolean
  manual: boolean
}

export interface CombatAttackInput {
  sessionId: number
  attackerId: number
  targetId: number
  outcomeTier?: 'miss' | 'minor' | 'major' | 'severe'
  actionId?: string
  actionName?: string
  attackTotal?: number
  damage?: number
  critical?: boolean
  advantage?: 'normal' | 'advantage' | 'disadvantage'
}

export interface CombatAttackRecord {
  id: number
  sessionId: number
  status: 'pending' | 'applied'
  attacker: CombatAttackParticipant
  target: CombatAttackParticipant
  actionName: string
  attack: CombatDiceRoll
  damage: CombatDiceRoll | null
  hit: boolean
  sceneSlug: string | null
  createdAt: string
  appliedAt: string | null
  resolution: DamageResolution | null
  manualOutcomeTier?: 'miss' | Exclude<DamageResolution['tier'], 'none'>
  after: CombatAttackParticipant | null
  useArmor: boolean
  timelineEventId: number | null
  pcSyncPending?: boolean
  fearCost?: number
  fearBefore?: number | null
  fearAfter?: number | null
}
