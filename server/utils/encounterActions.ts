import { randomInt } from 'node:crypto'
import { createError } from 'h3'
import type { Combatant, Database, StoredEncounterAction } from './db'
import type { SessionReference } from '~/types/daggerheart'
import type { CombatDiceRoll } from '~/types/combat'
import type { EncounterAction, EncounterActionInput, EncounterActionRecord, EncounterActionSource, FeatureApplyInput, FeatureEvent, FeatureStep } from '~/types/encounterActions'
import type { VaultService } from './vault'
import { combatId, conflictState, participant, queueCombatApply, rollCombatDamage, snapshotParticipant } from './combatAttacks'
import { resolveDaggerheartDamage } from './daggerheart'
import { markStress, runSteps, summonSlugs } from './featureSteps'
import { addReferenceCombatant } from './combatRoster'
import { snapshot } from './encounterRoster'
import { persistPcCombatant, type PcCombatantField } from './pcState'
import { withoutStatParts } from '~/utils/narrativeTimeline'
import { actsWhileDown, combatantFacts, hasCheckBranch, readEncounterActions, readSteps } from '~/utils/encounterActions'

function fail(statusCode: number, statusMessage: string): never {
  throw createError({ statusCode, statusMessage })
}

function activeCombat(db: Database, sessionId: number): void {
  const session = db.getSession(sessionId)
  if (!session) fail(404, 'Session not found')
  if (session.phase !== 'run' || !db.getCombatState(sessionId)?.active) fail(409, 'Session combat is not active')
}

function sourceSnapshot(db: Database, sessionId: number, source: EncounterActionSource, action: Pick<EncounterAction, 'when'>): Combatant | SessionReference {
  if (!source || typeof source !== 'object') fail(400, 'Action source is required')
  if (source.kind === 'adversary') {
    combatId(source.combatantId, 'combatantId')
    const enemy = db.getCombatant(source.combatantId)
    if (!enemy) fail(404, 'Action adversary not found')
    if (enemy.sessionId !== sessionId || enemy.isPlayer) fail(400, 'Source must be an adversary in this session')
    if (enemy.currentHp <= 0 && !actsWhileDown(action)) fail(409, 'Down adversaries cannot act')
    return enemy
  }
  if (source.kind !== 'environment') fail(400, 'Invalid action source kind')
  combatId(source.referenceId, 'referenceId')
  const reference = db.listSessionReferences(sessionId).find(item => item.id === source.referenceId)
  if (!reference || reference.referenceType !== 'environment') fail(404, 'Environment not found in this session')
  if (!db.getCombatState(sessionId)?.environmentReferenceIds?.includes(reference.id)) fail(409, 'Environment is not active in this combat')
  return reference
}

function targetSnapshot(db: Database, sessionId: number, targetId: number | undefined, requireAlive: boolean): Combatant | null {
  if (targetId === undefined) return null
  combatId(targetId, 'targetId')
  const target = db.getCombatant(targetId)
  if (!target) fail(404, 'Target not found')
  if (target.sessionId !== sessionId) fail(400, 'Target must belong to this session')
  if (requireAlive && target.currentHp <= 0) fail(409, 'Down combatants cannot be attacked')
  return target
}

const sourceKey = (source: EncounterActionSource) => source.kind === 'adversary' ? `a${source.combatantId}` : `e${source.referenceId}`

/** Applied uses of each feature by this source in the current fight. */
export function featureUsage(db: Database, sessionId: number, source: EncounterActionSource): Record<string, number> {
  const generation = db.getCombatGeneration(sessionId)
  const usage: Record<string, number> = {}
  for (const stored of db.listStoredEncounterActions(sessionId)) {
    if (stored.generation !== generation || stored.record.status !== 'applied' || sourceKey(stored.record.source) !== sourceKey(source)) continue
    usage[stored.record.action.id] = (usage[stored.record.action.id] ?? 0) + 1
  }
  return usage
}

function checkUses(db: Database, sessionId: number, source: EncounterActionSource, action: EncounterAction) {
  if (!action.uses) return
  const used = featureUsage(db, sessionId, source)[action.id] ?? 0
  if (used >= action.uses.max) fail(409, `${action.name} is used up for this fight (${used}/${action.uses.max})`)
}

function actionTargets(db: Database, input: EncounterActionInput): Combatant[] {
  const ids = input.targetIds ?? (input.targetId === undefined ? [] : [input.targetId])
  if (!Array.isArray(ids) || ids.length > 30) fail(400, 'targetIds must be a list of up to 30 combatants')
  return [...new Set(ids)].map(id => {
    return targetSnapshot(db, input.sessionId, id, false)!
  })
}

export function createEncounterAction(db: Database, input: EncounterActionInput, rollDie = (sides: number) => randomInt(1, sides + 1)): EncounterActionRecord {
  if (!input || typeof input !== 'object') fail(400, 'Action input is required')
  combatId(input.sessionId)
  if (typeof input.actionId !== 'string') fail(400, 'Action id is required')
  const advantage = input.advantage ?? 'normal'
  if (!['normal', 'advantage', 'disadvantage'].includes(advantage)) fail(400, 'Invalid advantage')
  return db.transaction(() => {
    activeCombat(db, input.sessionId)
    // whether a down source may act depends on the feature, so read its stat block without the down check first
    const statBlock = sourceSnapshot(db, input.sessionId, input.source, { when: [{ on: 'defeated' }] }).statBlock
    let actions
    try { actions = readEncounterActions(statBlock ?? {}) } catch (error) {
      fail(422, error instanceof Error ? error.message : 'Invalid saved actions')
    }
    const action = actions.find(item => item.id === input.actionId)
    if (!action) fail(404, 'Configured action not found')
    const source = sourceSnapshot(db, input.sessionId, input.source, action)
    if (action.type === 'passive' && !action.steps?.length) fail(400, 'Passive features without steps are reference-only')
    checkUses(db, input.sessionId, input.source, action)
    let steps: FeatureStep[]
    try { steps = input.steps === undefined ? action.steps ?? [] : readSteps(input.steps) } catch (error) {
      fail(400, error instanceof Error ? error.message : 'Invalid steps')
    }
    const targets = action.type === 'attack'
      ? [targetSnapshot(db, input.sessionId, input.targetId, true)].filter((t): t is Combatant => !!t)
      : actionTargets(db, input)
    const target = targets[0] ?? null
    let attack: CombatDiceRoll | null = null
    let damage: CombatDiceRoll | null = null
    let hit: boolean | null = null
    if (action.type === 'attack') {
      if (!target?.isPlayer) fail(400, 'Configured attacks require a player target')
      const values = Array.from({ length: advantage === 'normal' ? 1 : 2 }, () => rollDie(20))
      const chosen = advantage === 'disadvantage' ? Math.min(...values) : Math.max(...values)
      const modifier = action.modifier!
      attack = { expression: `${advantage === 'normal' ? 'd20' : advantage === 'advantage' ? 'max(2d20)' : 'min(2d20)'}${modifier >= 0 ? '+' : ''}${modifier}`, dice: [{ sides: 20, values }], modifier, total: chosen + modifier, critical: false, manual: false }
      hit = attack.total >= target.evasion
      if (hit) damage = rollCombatDamage(action.damage!, rollDie)
    }
    return db.insertEncounterAction({
      generation: db.getCombatGeneration(input.sessionId), source, target, targets, pendingPc: null,
      record: {
        sessionId: input.sessionId, status: 'pending', source: input.source,
        sourceName: input.source.kind === 'adversary' ? snapshotParticipant(db, source as Combatant).name : (source as SessionReference).label,
        action, target: target ? snapshotParticipant(db, target) : null, targets: targets.map(t => snapshotParticipant(db, t)), steps, attack, damage, hit,
        resolution: null, after: null, useArmor: false, fearBefore: null, fearAfter: null,
        sceneSlug: db.getActiveSceneSlug(input.sessionId), createdAt: new Date().toISOString(), appliedAt: null, timelineEventId: null,
      },
    })
  })
}

export function getEncounterAction(db: Database, id: number, sessionId: number): EncounterActionRecord {
  combatId(id, 'actionId')
  combatId(sessionId)
  const stored = db.getStoredEncounterAction(id, sessionId)
  if (!stored) fail(404, 'Action not found in this session')
  return pendingPcs(stored).length ? { ...stored.record, pcSyncPending: true } : stored.record
}

function pendingPcs(stored: StoredEncounterAction): Combatant[] {
  return stored.pendingPcs ?? (stored.pendingPc ? [stored.pendingPc] : [])
}

async function flushPc(db: Database, vault: VaultService, stored: StoredEncounterAction): Promise<void> {
  // Durable outbox: each PC is written, then dropped from the pending list, so a retry only writes what failed.
  for (const pending of pendingPcs(stored)) {
    const current = db.getActivePcCombatant(pending.pcSlug!) ?? db.getCombatant(pending.id)
    // Stress and armor are the player's own bookkeeping; write them only when a step changed them
    const fields: PcCombatantField[] = stored.pendingPcStress?.includes(pending.id) ? ['currentHp', 'conditions', 'currentStress', 'armorSlotsUsed'] : ['currentHp', 'conditions']
    await persistPcCombatant(vault, current?.pcSlug === pending.pcSlug ? current : pending, { fields })
    db.transaction(() => {
      const latest = db.getStoredEncounterAction(stored.record.id, stored.record.sessionId)!
      latest.pendingPcs = pendingPcs(latest).filter(pc => pc.id !== pending.id)
      latest.pendingPc = null
      db.saveEncounterAction(latest)
    })
  }
}

function readApplyInput(input: FeatureApplyInput): Required<FeatureApplyInput> {
  const outcomes = input.outcomes ?? {}
  const choices = input.choices ?? {}
  if (typeof outcomes !== 'object' || Array.isArray(outcomes) || Object.values(outcomes).some(v => v !== 'success' && v !== 'fail')) fail(400, 'outcomes must map target ids to success or fail')
  if (typeof choices !== 'object' || Array.isArray(choices) || Object.values(choices).some(v => !Number.isInteger(v) || v < 0)) fail(400, 'choices must map step paths to option numbers')
  return { outcomes, choices }
}

export function applyEncounterAction(db: Database, vault: VaultService, id: number, sessionId: number, useArmor: boolean, input: FeatureApplyInput = {}, rollDie = (sides: number) => randomInt(1, sides + 1)): Promise<EncounterActionRecord> {
  return queueCombatApply(db, async () => {
    const existing = getEncounterAction(db, id, sessionId)
    if (typeof useArmor !== 'boolean') fail(400, 'useArmor must be a boolean')
    const decided = readApplyInput(input ?? {})
    // vault reads cannot run inside the SQLite transaction, so summoned templates are read first
    const summons = new Map<string, Awaited<ReturnType<typeof snapshot>>>()
    if (existing.status !== 'applied') {
      for (const slug of new Set(summonSlugs(existing.steps ?? []))) {
        try { summons.set(slug, await snapshot(vault, 'adversary', slug)) } catch {
          fail(404, `Summoned adversary not found: ${slug}`)
        }
      }
    }
    const stored = db.transaction(() => {
      const stored = db.getStoredEncounterAction(id, sessionId)!
      const record = stored.record
      if (record.status === 'applied') {
        if (record.useArmor !== useArmor) fail(409, 'Action was already applied with a different armor choice')
        return stored
      }
      if (record.action.type === 'passive' && !record.steps?.length) fail(400, 'Passive features without steps are reference-only')
      if (record.action.type !== 'attack' && useArmor) fail(400, 'Armor is only supported for attacks')
      activeCombat(db, sessionId)
      if (db.getCombatGeneration(sessionId) !== stored.generation) fail(409, 'Action belongs to an earlier combat')
      const source = sourceSnapshot(db, sessionId, record.source, record.action)
      const changed = record.source.kind === 'adversary'
        ? conflictState(source as Combatant) !== conflictState(stored.source as Combatant)
        : JSON.stringify(source) !== JSON.stringify(stored.source)
      if (changed) fail(409, 'Source changed; create a new action')
      const storedTargets = stored.targets ?? (stored.target ? [stored.target] : [])
      const currentTargets = storedTargets.map(before => {
        const now = targetSnapshot(db, sessionId, before.id, record.action.type === 'attack')!
        if (conflictState(now) !== conflictState(before)) fail(409, 'Target changed; create a new action')
        return now
      })
      checkUses(db, sessionId, record.source, record.action)
      const steps = record.steps ?? []
      if (hasCheckBranch(steps)) {
        const missing = currentTargets.find(t => !decided.outcomes[String(t.id)])
        if (missing) fail(400, `Enter the reaction roll result for ${missing.name}`)
      }
      const target = currentTargets[0] ?? null
      const fearBefore = db.getCampaignFear() ?? db.getCombatState(sessionId)!.fear
      const fearAfter = fearBefore - record.action.fearCost
      if (fearAfter < 0) fail(409, 'Insufficient Fear')
      const adversary = record.source.kind === 'adversary' ? source as Combatant : null
      const state = new Map<number, Combatant>()
      const lines: string[] = []
      const events: FeatureEvent[] = []
      const stopped = { value: false }
      const reminders: string[] = []
      const actorFacts = (c: Combatant) => combatantFacts('target', c)
      // costs beyond Fear are paid by the adversary first
      const cost = record.action.cost
      if (cost && adversary) {
        const payer = { ...adversary }
        if (cost.stress) {
          if (payer.currentStress + cost.stress > payer.maxStress) fail(409, `Not enough Stress: ${record.sourceName} has ${payer.maxStress - payer.currentStress} left`)
          markStress(payer, cost.stress)
          lines.push(`${record.sourceName} marks ${cost.stress} Stress`)
        }
        if (cost.hp) {
          if (payer.currentHp <= cost.hp) fail(409, `Not enough HP: ${record.sourceName} would go down`)
          payer.currentHp -= cost.hp
          lines.push(`${record.sourceName} marks ${cost.hp} HP`)
        }
        state.set(payer.id, payer)
      }
      let resolution = null
      if (record.action.type === 'attack') {
        if (!target?.isPlayer) fail(409, 'Attack target is no longer a player')
        resolution = resolveDaggerheartDamage({ damage: record.damage?.total ?? 0, thresholdMajor: target.thresholdMajor, thresholdSevere: target.thresholdSevere, useArmor, armorAvailable: true })
        const hit = { ...target, currentHp: Math.max(0, target.currentHp - resolution.hpLoss) }
        state.set(target.id, hit)
        const base = { actorId: adversary?.id ?? null, actorIsPlayer: false, sourceId: adversary?.id ?? null, targetId: target.id }
        events.push({ ...base, name: record.hit ? 'attack.hit' : 'attack.missed', facts: actorFacts(target) })
        if (record.hit && record.damage) {
          const onTarget = { ...base, actorId: target.id, actorIsPlayer: true }
          events.push({ ...onTarget, name: 'damage.dealt', facts: [...actorFacts(hit), `event:severity:${resolution.tier}`] })
          if (resolution.hpLoss > 0) events.push({ ...onTarget, name: 'hp.marked', facts: actorFacts(hit) })
          if (target.currentHp > 0 && hit.currentHp === 0) events.push({ ...onTarget, name: 'defeated', facts: actorFacts(hit) })
        }
      }
      const fear = { value: fearAfter }
      const names = record.targets ?? (record.target ? [record.target] : [])
      runSteps(steps, currentTargets.map((combatant, index) => ({ combatant, name: names[index]?.name ?? combatant.name })), {
        source: adversary, sourceName: record.sourceName, sourceId: adversary?.id ?? null,
        hit: record.action.type === 'attack' ? record.hit : null,
        outcomes: decided.outcomes, choices: decided.choices,
        state, fear, rollDie, lines, events, stopped, reminders,
        summonName: slug => summons.get(slug)?.label ?? slug,
        summon: (slug, count) => {
          const template = summons.get(slug)
          if (!template) fail(409, `Summoned adversary not loaded: ${slug}`)
          for (const reference of db.importSessionReferences(sessionId, Array.from({ length: count }, () => template))) {
            addReferenceCombatant(db, sessionId, reference.id)
          }
        },
      })
      const before = new Map([...currentTargets, ...(adversary ? [adversary] : [])].map(c => [c.id, c]))
      for (const [cid, next] of state) {
        db.updateCombatant(cid, { currentHp: next.currentHp, currentStress: next.currentStress, armorSlotsUsed: next.armorSlotsUsed, conditions: next.conditions })
      }
      stored.pendingPcs = [...state.values()].filter(c => c.pcSlug)
      stored.pendingPcStress = stored.pendingPcs.filter(c => c.currentStress !== before.get(c.id)?.currentStress || c.armorSlotsUsed !== before.get(c.id)?.armorSlotsUsed).map(c => c.id)
      stored.pendingPc = null
      const after = target ? state.get(target.id) ?? target : null
      db.updateFearHope(sessionId, { fear: fear.value })
      const result = (record.action.type === 'attack'
        ? ` · ${record.hit ? 'hit' : 'miss'}`
        : '') + (lines.length ? ` · ${lines.join(' · ')}` : record.action.type === 'attack' ? '' : ' · manual effects')
      const event = db.addTimelineEvent(sessionId, {
        eventType: 'combat_action', sceneSlug: record.sceneSlug, metadata: { actionId: record.id },
        // the story of the use; HP, Stress and Fear bookkeeping stays on the record (open it from the timeline)
        content: withoutStatParts(`${record.sourceName} · ${record.action.name}${names.length ? ` -> ${names.map(t => t.name).join(', ')}` : ''}${result}`),
      })
      for (const [cid, next] of state) {
        const was = before.get(cid) ?? db.getCombatant(cid)
        if (was && was.currentHp > 0 && next.currentHp === 0) {
          const name = names.find(t => t.id === cid)?.name ?? (adversary?.id === cid ? record.sourceName : was.name)
          db.addTimelineEvent(sessionId, { eventType: 'combatant_down', content: `${name} is down`, sceneSlug: record.sceneSlug, entityRef: was.pcSlug ?? undefined })
        }
      }
      stored.record = { ...record, status: 'applied', useArmor, fearBefore, fearAfter: fear.value, resolution, effectResults: lines, events, stopped: stopped.value || undefined, reminders: reminders.length ? reminders : undefined, outcomes: decided.outcomes, choices: decided.choices, after: after ? participant(after, record.target!.name) : null, timelineEventId: event.id, appliedAt: new Date().toISOString() }
      db.saveEncounterAction(stored)
      return stored
    })
    try {
      await flushPc(db, vault, stored)
    } catch (cause) {
      throw createError({ statusCode: 503, statusMessage: 'Action applied, but PC vault sync failed; retry Apply with the same armor choice', data: { actionId: id, applied: true, pcSyncPending: true }, cause })
    }
    return getEncounterAction(db, id, sessionId)
  })
}
