import { randomInt } from 'node:crypto'
import { createError } from 'h3'
import type { Combatant, Database, StoredCombatAttack } from './db'
import type { VaultService } from './vault'
import { persistPcCombatant } from './pcState'
import { resolveDaggerheartDamage } from './daggerheart'
import type { CombatAttackInput, CombatAttackParticipant, CombatAttackRecord, CombatDiceRoll, CombatProfile } from '~/types/combat'
import { ATTACK_RANGES } from '~/types/daggerheart'

function fail(statusCode: number, statusMessage: string): never {
  throw createError({ statusCode, statusMessage })
}

export function combatId(value: unknown, name = 'sessionId'): number {
  const id = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) fail(400, `Invalid ${name}`)
  return id
}

type DiceTerm = { sign: number; count: number; sides: number } | { sign: number; constant: number }

function damageTerms(expression: string): DiceTerm[] {
  const compact = expression.replace(/\s+/g, '')
  if (expression.length > 256 || !/^(?:(?:[1-9]\d*)?d[1-9]\d*|\d+)(?:[+-](?:(?:[1-9]\d*)?d[1-9]\d*|\d+))*$/i.test(compact)) fail(422, 'Unsupported standard attack damage expression')
  let diceCount = 0
  return compact.match(/[+-]?[^+-]+/g)!.map(term => {
    const sign = term.startsWith('-') ? -1 : 1
    const token = term.replace(/^[+-]/, '')
    if (/d/i.test(token)) {
      const [countText, sidesText] = token.toLowerCase().split('d')
      const count = Number(countText || 1)
      const sides = Number(sidesText)
      diceCount += count
      if (diceCount > 100 || sides > 1000) fail(422, 'Standard attack dice exceed supported limits')
      return { sign, count, sides }
    }
    const constant = Number(token)
    if (!Number.isSafeInteger(constant) || constant > 1000000) fail(422, 'Standard attack damage exceeds supported limits')
    return { sign, constant }
  })
}

export function rollCombatDamage(expression: string, rollDie = (sides: number) => randomInt(1, sides + 1)): CombatDiceRoll {
  const dice: CombatDiceRoll['dice'] = []
  let modifier = 0
  let total = 0
  for (const term of damageTerms(expression)) {
    if ('constant' in term) {
      modifier += term.sign * term.constant
      total += term.sign * term.constant
    } else {
      const values = Array.from({ length: term.count }, () => rollDie(term.sides))
      dice.push({ sides: term.sides, values })
      total += term.sign * values.reduce((sum, value) => sum + value, 0)
    }
  }
  return { expression, dice, modifier, total: Math.max(0, total), critical: false, manual: false }
}

function standardAttackFearCost(statBlock: Record<string, unknown> | null): number {
  const fearCost = statBlock?.attackFearCost === undefined ? 1 : statBlock.attackFearCost
  if (typeof fearCost !== 'number' || !Number.isInteger(fearCost) || fearCost < 0 || fearCost > 12) fail(422, 'Invalid standard attack Fear cost (0-12)')
  return fearCost
}

export function combatProfile(combatant: Combatant): CombatProfile {
  let statBlock = combatant.statBlock ?? null
  let features = combatant.features ?? combatant.notes
  // Older reference imports stored exactly one key/value header followed by the full Markdown body.
  if (!statBlock && !combatant.isPlayer) {
    const separator = combatant.notes.indexOf('\n\n')
    const header = separator < 0 ? combatant.notes : combatant.notes.slice(0, separator)
    const recovered: Record<string, unknown> = {}
    const numericKeys = ['attackModifier', 'attackFearCost', 'difficulty', 'thresholdMajor', 'thresholdSevere', 'maxHp', 'maxStress', 'tier']
    const textKeys = ['attackName', 'attackDamage', 'attackDamageType', 'attackRange', 'role', 'name']
    for (const line of header.split('\n')) {
      const match = /^([A-Za-z]+): (.*)$/.exec(line)
      if (!match) continue
      const key = match[1]!
      const value = match[2]!
      if (numericKeys.includes(key) && /^-?\d+$/.test(value)) recovered[key] = Number(value)
      else if (textKeys.includes(key)) recovered[key] = value
    }
    if (Object.hasOwn(recovered, 'attackModifier') && typeof recovered.attackName === 'string' && typeof recovered.attackDamage === 'string') {
      statBlock = recovered
      features = separator < 0 ? '' : combatant.notes.slice(separator + 2)
    }
  }
  const actions: CombatProfile['actions'] = []
  if (!combatant.isPlayer && statBlock && Number.isSafeInteger(statBlock.attackModifier)
    && typeof statBlock.attackName === 'string' && statBlock.attackName.trim()
    && typeof statBlock.attackDamage === 'string' && statBlock.attackDamage.trim()
    && ['physical', 'magic'].includes(String(statBlock.attackDamageType))
    && (ATTACK_RANGES as readonly string[]).includes(String(statBlock.attackRange))) {
    const fearCost = standardAttackFearCost(statBlock)
    try {
      damageTerms(statBlock.attackDamage)
      actions.push({ id: 'standard', name: statBlock.attackName, modifier: statBlock.attackModifier as number, damage: statBlock.attackDamage, damageType: String(statBlock.attackDamageType), range: String(statBlock.attackRange), fearCost })
    } catch { /* Unsupported expressions remain visible as reference-only statistics. */ }
  }
  return { combatantId: combatant.id, actions, features, statBlock }
}

export function getCombatProfiles(db: Database, sessionId: number): CombatProfile[] {
  combatId(sessionId)
  if (!db.getSession(sessionId)) fail(404, 'Session not found')
  return db.getCombatants(sessionId).map(combatProfile)
}

export function participant(combatant: Combatant, nameOverride?: string): CombatAttackParticipant {
  const { id, name, isPlayer, evasion, thresholdMajor, thresholdSevere, currentHp, currentStress, maxStress, armorSlots, armorSlotsUsed, conditions } = combatant
  return { id, name: nameOverride ?? name, isPlayer, evasion, thresholdMajor, thresholdSevere, currentHp, currentStress, maxStress, armorSlots, armorSlotsUsed, conditions }
}

export function snapshotParticipant(db: Database, combatant: Combatant): CombatAttackParticipant {
  const copies = db.getCombatants(combatant.sessionId).filter(item => item.name === combatant.name)
  const name = copies.length > 1 ? `${combatant.name} ${copies.findIndex(item => item.id === combatant.id) + 1}` : combatant.name
  return participant(combatant, name)
}

function participants(db: Database, input: Pick<CombatAttackInput, 'sessionId' | 'attackerId' | 'targetId'>): [Combatant, Combatant] {
  const session = db.getSession(input.sessionId)
  if (!session) fail(404, 'Session not found')
  if (session.phase !== 'run') fail(409, 'Session is not running')
  if (!db.getCombatState(input.sessionId)?.active) fail(409, 'Combat is not active')
  const attacker = db.getCombatant(input.attackerId)
  const target = db.getCombatant(input.targetId)
  if (!attacker || !target) fail(404, 'Attacker or target not found')
  if (attacker.sessionId !== input.sessionId || target.sessionId !== input.sessionId) fail(400, 'Combatants must belong to this session')
  if (attacker.id === target.id) fail(400, 'Cannot attack yourself')
  if (attacker.isPlayer === target.isPlayer) fail(400, 'Only opposing-side attacks are supported')
  if (attacker.currentHp <= 0 || target.currentHp <= 0) fail(409, 'Down combatants cannot attack or be targeted')
  return [attacker, target]
}

export function createCombatAttack(db: Database, input: CombatAttackInput, rollDie = (sides: number) => randomInt(1, sides + 1)): CombatAttackRecord {
  if (!input || typeof input !== 'object') fail(400, 'Attack input is required')
  combatId(input.sessionId)
  combatId(input.attackerId, 'attackerId')
  combatId(input.targetId, 'targetId')
  const [attacker, target] = participants(db, input)
  let attack: CombatDiceRoll
  let damage: CombatDiceRoll | null = null
  let actionName: string
  let hit: boolean
  let fearCost = 0
  if (attacker.isPlayer) {
    if (input.actionName !== undefined && (typeof input.actionName !== 'string' || input.actionName.length > 200)) fail(400, 'Invalid action name')
    actionName = input.actionName?.trim() || 'Attack'
    if (input.outcomeTier !== undefined) {
      if (!['miss', 'minor', 'major', 'severe'].includes(input.outcomeTier)) fail(400, 'Invalid damage outcome')
      if (target.isPlayer) fail(400, 'Quick damage outcomes require a player attacking an adversary')
      if (input.attackTotal !== undefined || input.damage !== undefined || input.critical !== undefined) fail(400, 'Do not combine a selected outcome with attack rolls')
      if (input.outcomeTier === 'miss') {
        attack = { expression: 'Selected miss', dice: [], modifier: 0, total: Math.max(0, target.evasion - 1), critical: false, manual: true }
        hit = false
      } else {
        const threshold = input.outcomeTier === 'minor' ? Math.max(1, target.thresholdMajor - 1)
          : input.outcomeTier === 'major' ? Math.max(1, target.thresholdMajor)
            : Math.max(1, target.thresholdSevere)
        attack = { expression: 'Selected outcome', dice: [], modifier: 0, total: target.evasion, critical: false, manual: true }
        damage = { expression: `${input.outcomeTier} outcome`, dice: [], modifier: 0, total: threshold, critical: false, manual: true }
        hit = true
      }
    } else {
      if (!Number.isSafeInteger(input.attackTotal) || Math.abs(input.attackTotal!) > 1000000) fail(400, 'Enter an integer attack total')
      if (!Number.isSafeInteger(input.damage) || input.damage! < 0 || input.damage! > 1000000) fail(400, 'Enter non-negative integer final damage')
      if (input.critical !== undefined && typeof input.critical !== 'boolean') fail(400, 'Invalid critical flag')
      attack = { expression: 'Manual attack', dice: [], modifier: 0, total: input.attackTotal!, critical: input.critical === true, manual: true }
      hit = attack.critical || attack.total >= target.evasion
      if (hit) damage = { expression: 'Manual final damage', dice: [], modifier: 0, total: input.damage!, critical: attack.critical, manual: true }
    }
  } else {
    if (input.outcomeTier !== undefined || input.attackTotal !== undefined || input.damage !== undefined || input.critical !== undefined || input.actionName !== undefined) fail(400, 'Adversary attack and damage must be rolled by the server')
    if (input.actionId !== 'standard') fail(400, 'Choose the standard adversary attack')
    const advantage = input.advantage ?? 'normal'
    if (!['normal', 'advantage', 'disadvantage'].includes(advantage)) fail(400, 'Invalid advantage')
    const action = combatProfile(attacker).actions.find(action => action.id === 'standard')
    if (!action) fail(422, 'This adversary has no supported structured standard attack')
    actionName = action.name
    fearCost = action.fearCost!
    const values = Array.from({ length: advantage === 'normal' ? 1 : 2 }, () => rollDie(20))
    const chosen = advantage === 'disadvantage' ? Math.min(...values) : Math.max(...values)
    attack = { expression: `${advantage === 'normal' ? 'd20' : advantage === 'advantage' ? 'max(2d20)' : 'min(2d20)'}${action.modifier >= 0 ? '+' : ''}${action.modifier}`, dice: [{ sides: 20, values }], modifier: action.modifier, total: chosen + action.modifier, critical: false, manual: false }
    hit = attack.total >= target.evasion
    if (hit) damage = rollCombatDamage(action.damage, rollDie)
  }
  return db.transaction(() => db.insertCombatAttack({
    generation: db.getCombatGeneration(input.sessionId), attacker, target, pendingPc: null,
    record: { sessionId: input.sessionId, status: 'pending', attacker: snapshotParticipant(db, attacker), target: snapshotParticipant(db, target), actionName, attack, damage, hit, fearCost, fearBefore: null, fearAfter: null, sceneSlug: db.getActiveSceneSlug(input.sessionId), createdAt: new Date().toISOString(), appliedAt: null, resolution: null, ...(input.outcomeTier ? { manualOutcomeTier: input.outcomeTier } : {}), after: null, useArmor: false, timelineEventId: null },
  }))
}

export function getCombatAttack(db: Database, id: number, sessionId: number): CombatAttackRecord {
  combatId(id, 'attackId')
  combatId(sessionId)
  const stored = db.getStoredCombatAttack(id, sessionId)
  if (!stored) fail(404, 'Attack not found in this session')
  return exposedRecord(stored)
}

function exposedRecord(stored: StoredCombatAttack): CombatAttackRecord {
  return stored.pendingPc ? { ...stored.record, pcSyncPending: true } : stored.record
}

export function conflictState(combatant: Combatant): string {
  if (!combatant.isPlayer) return JSON.stringify(combatant)
  const { currentHope, currentStress, maxStress, armorSlots, armorSlotsUsed, ...tracked } = combatant
  return JSON.stringify(tracked)
}

async function flushPc(db: Database, vault: VaultService, stored: StoredCombatAttack): Promise<void> {
  if (!stored.pendingPc) return
  // Durable outbox: the DB and timeline commit once; failed vault writes are retried without resolving again.
  const current = db.getActivePcCombatant(stored.pendingPc.pcSlug!) ?? db.getCombatant(stored.pendingPc.id)
  await persistPcCombatant(vault, current?.pcSlug === stored.pendingPc.pcSlug ? current : stored.pendingPc, { hpAndConditionsOnly: true })
  db.transaction(() => {
    const latest = db.getStoredCombatAttack(stored.record.id, stored.record.sessionId)!
    latest.pendingPc = null
    db.saveCombatAttack(latest)
  })
}

const applyQueues = new WeakMap<Database, Promise<unknown>>()

export function queueCombatApply<T>(db: Database, apply: () => Promise<T>): Promise<T> {
  const operation = (applyQueues.get(db) ?? Promise.resolve()).catch(() => {}).then(apply)
  applyQueues.set(db, operation)
  return operation
}

export function applyCombatAttack(db: Database, vault: VaultService, id: number, sessionId: number, useArmor: boolean): Promise<CombatAttackRecord> {
  return queueCombatApply(db, () => applyAttack(db, vault, id, sessionId, useArmor))
}

async function applyAttack(db: Database, vault: VaultService, id: number, sessionId: number, useArmor: boolean): Promise<CombatAttackRecord> {
  getCombatAttack(db, id, sessionId)
  if (typeof useArmor !== 'boolean') fail(400, 'useArmor must be a boolean')
  const stored = db.transaction(() => {
    const stored = db.getStoredCombatAttack(id, sessionId)!
    const record = stored.record
    if (record.status === 'applied') {
      if (record.useArmor !== useArmor) fail(409, 'Attack was already applied with a different armor choice')
      return stored
    }
    const [attacker, target] = participants(db, { sessionId, attackerId: stored.attacker.id, targetId: stored.target.id })
    if (db.getCombatGeneration(sessionId) !== stored.generation) fail(409, 'Attack belongs to an earlier combat')
    if (conflictState(attacker) !== conflictState(stored.attacker) || conflictState(target) !== conflictState(stored.target)) fail(409, 'Combatants changed; create a new attack')
    if (!target.isPlayer && useArmor && record.hit && record.damage!.total > 0 && target.armorSlotsUsed >= target.armorSlots) fail(409, 'No armor slots available')
    const fearCost = record.fearCost ?? (stored.attacker.isPlayer ? 0 : standardAttackFearCost(combatProfile(stored.attacker).statBlock))
    const fearBefore = db.getCampaignFear() ?? db.getCombatState(sessionId)!.fear
    const fearAfter = fearBefore - fearCost
    if (fearAfter < 0) fail(409, 'Insufficient Fear')
    const resolution = resolveDaggerheartDamage({ damage: record.damage?.total ?? 0, thresholdMajor: target.thresholdMajor, thresholdSevere: target.thresholdSevere, ...(record.manualOutcomeTier && record.manualOutcomeTier !== 'miss' ? { tier: record.manualOutcomeTier } : {}), useArmor, armorAvailable: target.isPlayer || target.armorSlotsUsed < target.armorSlots })
    const after = { ...target, currentHp: Math.max(0, target.currentHp - resolution.hpLoss), armorSlotsUsed: target.armorSlotsUsed + (!target.isPlayer && resolution.armorUsed ? 1 : 0) }
    db.updateCombatant(target.id, { currentHp: after.currentHp, ...(!target.isPlayer ? { armorSlotsUsed: after.armorSlotsUsed } : {}) })
    db.updateFearHope(sessionId, { fear: fearAfter })
    const loss = target.currentHp - after.currentHp
    const event = db.addTimelineEvent(sessionId, { eventType: 'combat_attack', content: `${record.attacker.name} -> ${record.target.name} · ${record.actionName} · ${record.manualOutcomeTier && record.manualOutcomeTier !== 'miss' ? `${record.manualOutcomeTier} outcome` : record.hit ? 'hit' : 'miss'} · ${loss} HP lost${resolution.armorUsed ? ' · Armor used' : ''}${fearCost > 0 ? ` · ${fearCost} Fear spent` : ''}`, sceneSlug: record.sceneSlug, metadata: { attackId: record.id } })
    if (after.currentHp === 0 && target.currentHp > 0) {
      db.addTimelineEvent(sessionId, { eventType: 'combatant_down', content: `${record.target.name} is down`, sceneSlug: record.sceneSlug, entityRef: target.pcSlug ?? undefined })
    }
    stored.record = { ...record, status: 'applied', appliedAt: new Date().toISOString(), resolution, after: participant(after, record.target.name), useArmor, fearCost, fearBefore, fearAfter, timelineEventId: event.id }
    stored.pendingPc = after.pcSlug ? after : null
    db.saveCombatAttack(stored)
    return stored
  })
  try {
    await flushPc(db, vault, stored)
  } catch (cause) {
    throw createError({ statusCode: 503, statusMessage: 'Attack applied, but PC vault sync failed; retry Apply with the same armor choice', data: { attackId: id, applied: true }, cause })
  }
  return getCombatAttack(db, id, sessionId)
}
