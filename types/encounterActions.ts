import type { CombatAttackParticipant, CombatDiceRoll } from './combat'
import type { DamageResolution } from './daggerheart'

export const ENCOUNTER_ACTION_TYPES = ['attack', 'action', 'reaction', 'passive'] as const

/** A number, or dice like '2d6+3'. */
export type FeatureValue = number | string

/**
 * A yes/no test over facts like 'target:pc', 'target:condition:vulnerable', 'source:hp:half',
 * 'source:stress:full', 'event:severity:severe'. Facts are lower-case.
 */
export type FeaturePredicate = string | { not: FeaturePredicate } | { and: FeaturePredicate[] } | { or: FeaturePredicate[] }

/** Who a step acts on. Inside onHit/onMiss/onSuccess/onFail, 'targets' means the targets in that branch. */
export type FeatureWho = 'source' | 'targets'

export const FEATURE_EVENTS = ['attack.declared', 'attack.hit', 'attack.missed', 'damage.dealt', 'hp.marked', 'stress.marked', 'condition.gained', 'defeated'] as const
export type FeatureEventName = typeof FEATURE_EVENTS[number]

/** Something that happened in combat; features react to it through `when`. */
export interface FeatureEvent {
  name: FeatureEventName
  /** who the trigger's `who` is about: the attacker for attack events, the creature it happened to otherwise */
  actorId: number | null
  actorIsPlayer: boolean
  sourceId: number | null
  targetId: number | null
  /** facts about the event for `if` tests, e.g. 'target:pc', 'event:severity:major' */
  facts: string[]
}

export interface FeatureTrigger {
  on: FeatureEventName
  /** whose event: this adversary's own, another adversary's, a PC's, or anyone's */
  who?: 'self' | 'ally' | 'enemy' | 'any'
  if?: FeaturePredicate
}

export type FeatureStep =
  | { do: 'damage'; who?: FeatureWho; amount: FeatureValue; type?: 'physical' | 'magic' }
  | { do: 'mark' | 'clear'; what: 'hp' | 'stress' | 'armor'; who: FeatureWho; amount?: FeatureValue }
  | { do: 'fear'; amount: FeatureValue }
  | { do: 'condition'; who?: FeatureWho; add?: string; remove?: string }
  | { do: 'summon'; slug: string; count: FeatureValue }
  | { do: 'spotlight'; who?: FeatureWho }
  | { do: 'defeat'; who: FeatureWho }
  | { do: 'if'; test: FeaturePredicate; then: FeatureStep[]; else?: FeatureStep[] }
  | { do: 'onHit' | 'onMiss' | 'onSuccess' | 'onFail'; then: FeatureStep[] }
  | { do: 'choose'; prompt: string; options: Array<{ label: string; then: FeatureStep[] }> }
  | { do: 'ask'; prompt: string }
  | { do: 'note'; text: string }
  /** cancels the attack that triggered this feature (attack.declared) */
  | { do: 'stop' }

export const FEATURE_STEP_KINDS = ['damage', 'mark', 'clear', 'fear', 'condition', 'summon', 'spotlight', 'defeat', 'if', 'onHit', 'onMiss', 'onSuccess', 'onFail', 'choose', 'ask', 'note', 'stop'] as const

export interface FeatureTargets {
  pick: 'none' | 'one' | 'many' | 'all'
  side?: 'pc' | 'adversary' | 'any'
  /** for 'many': how many at most */
  count?: number
  /** label only; the DM judges distance */
  range?: string
}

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
  /** events that offer this feature during combat */
  when?: FeatureTrigger[]
  /** must hold for each target (checked when you pick targets; you can still go ahead) */
  if?: FeaturePredicate
  /** costs beyond Fear, paid by this adversary */
  cost?: { stress?: number; hp?: number }
  targets?: FeatureTargets
  /** a reaction roll each target makes; you enter success or failure */
  check?: { trait: string; difficulty?: number }
  steps?: FeatureStep[]
  /** how often it can be used; 'combat' resets when a new fight starts */
  uses?: { max: number; per: 'combat' }
}

export type EncounterActionSource =
  | { kind: 'adversary'; combatantId: number }
  | { kind: 'environment'; referenceId: number }

export interface EncounterActionInput {
  sessionId: number
  source: EncounterActionSource
  actionId: string
  targetId?: number
  /** non-attack actions: every chosen target (targetId is still accepted as a single target) */
  targetIds?: number[]
  /** the steps to run; defaults to the feature's saved steps */
  steps?: FeatureStep[]
  advantage?: 'normal' | 'advantage' | 'disadvantage'
}

/** What the DM decided at the table, sent with Apply. */
export interface FeatureApplyInput {
  /** reaction-roll result per target id */
  outcomes?: Record<string, 'success' | 'fail'>
  /** chosen option index per choose-step path (see stepPaths) */
  choices?: Record<string, number>
}

export interface EncounterActionRecord {
  id: number
  sessionId: number
  status: 'pending' | 'applied'
  source: EncounterActionSource
  sourceName: string
  action: EncounterAction
  target: CombatAttackParticipant | null
  /** every target; older records only have target */
  targets?: CombatAttackParticipant[]
  steps?: FeatureStep[]
  /** what the steps did, one line each, filled on apply */
  effectResults?: string[]
  outcomes?: FeatureApplyInput['outcomes']
  choices?: FeatureApplyInput['choices']
  /** events this use caused; the Run page offers matching reactions */
  events?: FeatureEvent[]
  /** a stop step ran: the attack that triggered this feature does not happen */
  stopped?: boolean
  /** Remember steps that ran; the Run page shows each as a toast */
  reminders?: string[]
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
