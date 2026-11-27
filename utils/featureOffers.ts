import type { CombatAttackRecord } from '~/types/combat'
import type { EncounterAction, EncounterActionSource, FeatureEvent, FeatureTrigger } from '~/types/encounterActions'
import { combatantFacts, evalPredicate, readEncounterActions } from './encounterActions'

/** Events from a basic attack (the attack dialog), shaped like the ones feature steps report. */
export function eventsFromAttack(record: CombatAttackRecord): FeatureEvent[] {
  if (record.status !== 'applied') return []
  const { attacker, target } = record
  const after = record.after ?? target
  const onTarget = { actorId: target.id, actorIsPlayer: target.isPlayer, sourceId: attacker.id, targetId: target.id }
  const events: FeatureEvent[] = [{
    name: record.hit ? 'attack.hit' : 'attack.missed', actorId: attacker.id, actorIsPlayer: attacker.isPlayer,
    sourceId: attacker.id, targetId: target.id, facts: combatantFacts('target', target),
  }]
  if (record.hit && record.resolution) {
    events.push({ ...onTarget, name: 'damage.dealt', facts: [...combatantFacts('target', after), `event:severity:${record.resolution.tier}`] })
    if (record.resolution.hpLoss > 0) events.push({ ...onTarget, name: 'hp.marked', facts: combatantFacts('target', after) })
    if (target.currentHp > 0 && after.currentHp === 0) events.push({ ...onTarget, name: 'defeated', facts: combatantFacts('target', after) })
  }
  return events
}

type FactSource = Parameters<typeof combatantFacts>[1]

/** The moment before an adversary rolls an attack; features can react first (and may stop it). */
export function eventBeforeAttack(attacker: FactSource & { id: number }, target?: FactSource & { id: number }): FeatureEvent {
  return {
    name: 'attack.declared', actorId: attacker.id, actorIsPlayer: attacker.isPlayer, sourceId: attacker.id, targetId: target?.id ?? null,
    facts: [...combatantFacts('source', attacker), ...(target ? combatantFacts('target', target) : [])],
  }
}

/** Events from a change made by hand (card buttons): HP or Stress marked, conditions gained, defeated. */
export function eventsFromChange(before: FactSource & { id: number }, after: FactSource & { id: number }): FeatureEvent[] {
  const base = { actorId: after.id, actorIsPlayer: after.isPlayer, sourceId: null, targetId: after.id }
  const facts = combatantFacts('target', after)
  const events: FeatureEvent[] = []
  if (after.currentHp < before.currentHp) events.push({ ...base, name: 'hp.marked', facts })
  if (after.currentStress > before.currentStress) events.push({ ...base, name: 'stress.marked', facts })
  const had = new Set((before.conditions ?? '').split(',').map(c => c.trim()).filter(Boolean))
  for (const condition of (after.conditions ?? '').split(',').map(c => c.trim()).filter(c => c && !had.has(c))) {
    events.push({ ...base, name: 'condition.gained', facts: [...facts, `event:condition:${condition.toLowerCase()}`] })
  }
  if (before.currentHp > 0 && after.currentHp === 0) events.push({ ...base, name: 'defeated', facts })
  return events
}

/** Events from damage applied without an attack (the Damage button). */
export function eventsFromDamage(before: FactSource & { id: number }, after: FactSource & { id: number }, tier: string): FeatureEvent[] {
  return [
    { actorId: after.id, actorIsPlayer: after.isPlayer, sourceId: null, targetId: after.id, name: 'damage.dealt', facts: [...combatantFacts('target', after), `event:severity:${tier}`] },
    ...eventsFromChange(before, after),
  ]
}

export interface FeatureReactor {
  source: EncounterActionSource
  /** the combatant id for adversaries; null for environments */
  combatantId: number | null
  name: string
  statBlock: Record<string, unknown> | null
  /** applied uses per feature id this fight; used-up features are not offered */
  usage?: Record<string, number>
}

export interface FeatureOffer {
  source: EncounterActionSource
  sourceName: string
  action: EncounterAction
  trigger: FeatureTrigger
  event: FeatureEvent
}

function matches(trigger: FeatureTrigger, event: FeatureEvent, reactor: FeatureReactor): boolean {
  if (trigger.on !== event.name) return false
  const who = trigger.who ?? 'self'
  if (who === 'self' && (reactor.combatantId === null || event.actorId !== reactor.combatantId)) return false
  if (who === 'ally' && (event.actorIsPlayer || event.actorId === reactor.combatantId)) return false
  if (who === 'enemy' && !event.actorIsPlayer) return false
  return !trigger.if || evalPredicate(trigger.if, new Set(event.facts))
}

/** Features whose `when` matches one of the events; each feature is offered at most once per batch. */
export function findOffers(events: FeatureEvent[], reactors: FeatureReactor[]): FeatureOffer[] {
  const offers: FeatureOffer[] = []
  for (const reactor of reactors) {
    let actions: EncounterAction[] = []
    try { actions = readEncounterActions(reactor.statBlock ?? {}) } catch { continue }
    for (const action of actions) {
      if (action.uses && (reactor.usage?.[action.id] ?? 0) >= action.uses.max) continue
      for (const trigger of action.when ?? []) {
        const event = events.find(e => matches(trigger, e, reactor))
        if (event) {
          offers.push({ source: reactor.source, sourceName: reactor.name, action, trigger, event })
          break
        }
      }
    }
  }
  return offers
}
