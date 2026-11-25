import { randomInt } from 'node:crypto'
import { createError } from 'h3'
import type { Combatant, Database, StoredEncounterAction } from './db'
import type { SessionReference } from '~/types/daggerheart'
import type { CombatDiceRoll } from '~/types/combat'
import type { EncounterActionInput, EncounterActionRecord, EncounterActionSource } from '~/types/encounterActions'
import type { VaultService } from './vault'
import { combatId, conflictState, participant, queueCombatApply, rollCombatDamage, snapshotParticipant } from './combatAttacks'
import { resolveDaggerheartDamage } from './daggerheart'
import { persistPcCombatant } from './pcState'
import { readEncounterActions } from '~/utils/encounterActions'

function fail(statusCode: number, statusMessage: string): never {
  throw createError({ statusCode, statusMessage })
}

function activeCombat(db: Database, sessionId: number): void {
  const session = db.getSession(sessionId)
  if (!session) fail(404, 'Session not found')
  if (session.phase !== 'run' || !db.getCombatState(sessionId)?.active) fail(409, 'Session combat is not active')
}

function sourceSnapshot(db: Database, sessionId: number, source: EncounterActionSource): Combatant | SessionReference {
  if (!source || typeof source !== 'object') fail(400, 'Action source is required')
  if (source.kind === 'adversary') {
    combatId(source.combatantId, 'combatantId')
    const enemy = db.getCombatant(source.combatantId)
    if (!enemy) fail(404, 'Action adversary not found')
    if (enemy.sessionId !== sessionId || enemy.isPlayer) fail(400, 'Source must be an adversary in this session')
    if (enemy.currentHp <= 0) fail(409, 'Down adversaries cannot act')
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

export function createEncounterAction(db: Database, input: EncounterActionInput, rollDie = (sides: number) => randomInt(1, sides + 1)): EncounterActionRecord {
  if (!input || typeof input !== 'object') fail(400, 'Action input is required')
  combatId(input.sessionId)
  if (typeof input.actionId !== 'string') fail(400, 'Action id is required')
  const advantage = input.advantage ?? 'normal'
  if (!['normal', 'advantage', 'disadvantage'].includes(advantage)) fail(400, 'Invalid advantage')
  return db.transaction(() => {
    activeCombat(db, input.sessionId)
    const source = sourceSnapshot(db, input.sessionId, input.source)
    let actions
    try { actions = readEncounterActions(source.statBlock ?? {}) } catch (error) {
      fail(422, error instanceof Error ? error.message : 'Invalid saved actions')
    }
    const action = actions.find(item => item.id === input.actionId)
    if (!action) fail(404, 'Configured action not found')
    if (action.type === 'passive') fail(400, 'Passive features are reference-only')
    const target = targetSnapshot(db, input.sessionId, input.targetId, action.type === 'attack')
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
      generation: db.getCombatGeneration(input.sessionId), source, target, pendingPc: null,
      record: {
        sessionId: input.sessionId, status: 'pending', source: input.source,
        sourceName: input.source.kind === 'adversary' ? snapshotParticipant(db, source as Combatant).name : (source as SessionReference).label,
        action, target: target ? snapshotParticipant(db, target) : null, attack, damage, hit,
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
  return stored.pendingPc ? { ...stored.record, pcSyncPending: true } : stored.record
}

async function flushPc(db: Database, vault: VaultService, stored: StoredEncounterAction): Promise<void> {
  if (!stored.pendingPc) return
  const current = db.getActivePcCombatant(stored.pendingPc.pcSlug!) ?? db.getCombatant(stored.pendingPc.id)
  await persistPcCombatant(vault, current?.pcSlug === stored.pendingPc.pcSlug ? current : stored.pendingPc, { hpAndConditionsOnly: true })
  db.transaction(() => {
    const latest = db.getStoredEncounterAction(stored.record.id, stored.record.sessionId)!
    latest.pendingPc = null
    db.saveEncounterAction(latest)
  })
}

export function applyEncounterAction(db: Database, vault: VaultService, id: number, sessionId: number, useArmor: boolean): Promise<EncounterActionRecord> {
  return queueCombatApply(db, async () => {
    getEncounterAction(db, id, sessionId)
    if (typeof useArmor !== 'boolean') fail(400, 'useArmor must be a boolean')
    const stored = db.transaction(() => {
      const stored = db.getStoredEncounterAction(id, sessionId)!
      const record = stored.record
      if (record.status === 'applied') {
        if (record.useArmor !== useArmor) fail(409, 'Action was already applied with a different armor choice')
        return stored
      }
      if (record.action.type === 'passive') fail(400, 'Passive features are reference-only')
      if (record.action.type !== 'attack' && useArmor) fail(400, 'Armor is only supported for attacks')
      activeCombat(db, sessionId)
      if (db.getCombatGeneration(sessionId) !== stored.generation) fail(409, 'Action belongs to an earlier combat')
      const source = sourceSnapshot(db, sessionId, record.source)
      const changed = record.source.kind === 'adversary'
        ? conflictState(source as Combatant) !== conflictState(stored.source as Combatant)
        : JSON.stringify(source) !== JSON.stringify(stored.source)
      if (changed) fail(409, 'Source changed; create a new action')
      const target = targetSnapshot(db, sessionId, stored.target?.id, record.action.type === 'attack')
      if (target && stored.target && conflictState(target) !== conflictState(stored.target)) fail(409, 'Target changed; create a new action')
      const fearBefore = db.getCampaignFear() ?? db.getCombatState(sessionId)!.fear
      const fearAfter = fearBefore - record.action.fearCost
      if (fearAfter < 0) fail(409, 'Insufficient Fear')
      let resolution = null
      let after = target
      if (record.action.type === 'attack') {
        if (!target?.isPlayer) fail(409, 'Attack target is no longer a player')
        resolution = resolveDaggerheartDamage({ damage: record.damage?.total ?? 0, thresholdMajor: target.thresholdMajor, thresholdSevere: target.thresholdSevere, useArmor, armorAvailable: true })
        after = { ...target, currentHp: Math.max(0, target.currentHp - resolution.hpLoss) }
        db.updateCombatant(target.id, { currentHp: after.currentHp })
        stored.pendingPc = after.pcSlug ? after : null
      }
      db.updateFearHope(sessionId, { fear: fearAfter })
      const result = record.action.type === 'attack'
        ? ` · ${record.hit ? 'hit' : 'miss'} · ${target!.currentHp - after!.currentHp} HP lost${resolution?.armorUsed ? ' · Armor used' : ''}`
        : ' · manual effects'
      const event = db.addTimelineEvent(sessionId, {
        eventType: 'combat_action', sceneSlug: record.sceneSlug, metadata: { actionId: record.id },
        content: `${record.sourceName} · ${record.action.name}${record.target ? ` -> ${record.target.name}` : ''}${result}${record.action.fearCost > 0 ? ` · ${record.action.fearCost} Fear spent` : ''}`,
      })
      if (target && after && target.currentHp > 0 && after.currentHp === 0) {
        db.addTimelineEvent(sessionId, { eventType: 'combatant_down', content: `${record.target!.name} is down`, sceneSlug: record.sceneSlug, entityRef: target.pcSlug ?? undefined })
      }
      stored.record = { ...record, status: 'applied', useArmor, fearBefore, fearAfter, resolution, after: after ? participant(after, record.target!.name) : null, timelineEventId: event.id, appliedAt: new Date().toISOString() }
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
