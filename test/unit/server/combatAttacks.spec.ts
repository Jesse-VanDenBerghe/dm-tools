import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import BetterSqlite3 from 'better-sqlite3'
import { createDatabase, type Combatant, type Database } from '~/server/utils/db'
import { VaultService } from '~/server/utils/vault'
import { persistPcCombatant } from '~/server/utils/pcState'
import { addReferenceCombatant } from '~/server/utils/combatRoster'
import { applyCombatAttack, combatId, combatProfile, createCombatAttack, getCombatAttack, getCombatProfiles, rollCombatDamage } from '~/server/utils/combatAttacks'

const ROOT = join(__dirname, '__combat-attacks-test__')
const stats = { difficulty: 12, attackName: 'Claws', attackModifier: 2, attackDamage: '2d6 + 3', attackDamageType: 'physical', attackRange: 'very close' }
const features = '## Features\n\n**Counter — Reaction:** This remains manual.'

describe('directional combat attacks', () => {
  let db: Database
  let vault: VaultService
  let sessionId: number
  let pc: Combatant
  let enemy: Combatant

  beforeEach(async () => {
    mkdirSync(ROOT, { recursive: true })
    vault = new VaultService(join(ROOT, 'vault'))
    db = createDatabase(':memory:')
    sessionId = db.createSession({ phase: 'run' }).id
    db.startCombat(sessionId)
    db.updateFearHope(sessionId, { fear: 6 })
    await vault.writeEntity('pc', 'hero', { name: 'Hero', max_hp: 6, max_stress: 6, current_stress: 2, current_hope: 5, armor_slots_used: 1, custom: 'preserved' }, 'PC biography')
    pc = db.addCombatant(sessionId, { name: 'Hero', maxHp: 6, currentHp: 6, isPlayer: true, pcSlug: 'hero', evasion: 12, thresholdMajor: 6, thresholdSevere: 10, armorSlots: 2, maxStress: 6, currentHope: 3 })
    enemy = db.addCombatant(sessionId, { name: 'Raider', maxHp: 6, currentHp: 6, isPlayer: false, evasion: 12, thresholdMajor: 6, thresholdSevere: 10, statBlock: stats, features })
  })

  afterEach(() => {
    db.close()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    rmSync(ROOT, { recursive: true, force: true })
  })

  function manual(damage: number, attackTotal = 12, critical = false) {
    return createCombatAttack(db, { sessionId, attackerId: pc.id, targetId: enemy.id, attackTotal, damage, critical, actionName: 'Sword' })
  }

  function automated(values = [10, 3, 4], advantage: 'normal' | 'advantage' | 'disadvantage' = 'normal') {
    const roll = vi.fn(() => values.shift()!)
    return { record: createCombatAttack(db, { sessionId, attackerId: enemy.id, targetId: pc.id, actionId: 'standard', advantage }, roll), roll }
  }

  it('exposes only supported structured standard attacks, preserving Markdown features', () => {
    expect(getCombatProfiles(db, sessionId)).toContainEqual({ combatantId: enemy.id, actions: [{ id: 'standard', name: 'Claws', modifier: 2, damage: '2d6 + 3', damageType: 'physical', range: 'very close', fearCost: 1 }], features, statBlock: stats })
    expect(combatProfile(pc).actions).toEqual([])
    expect(() => getCombatProfiles(db, 999)).toThrow('Session not found')
  })

  it('safely recovers legacy reference headers without interpreting Markdown or fetching live vault data', () => {
    const notes = Object.entries(stats).map(([key, value]) => `${key}: ${value}`).join('\n') + '\n\n' + features
    const legacy = { ...enemy, statBlock: undefined, features: undefined, notes }
    expect(combatProfile(legacy)).toMatchObject({ statBlock: stats, features, actions: [{ id: 'standard', name: 'Claws' }] })
    expect(combatProfile({ ...legacy, notes: `attackFearCost: 0\n${notes}` }).actions[0]?.fearCost).toBe(0)
    expect(combatProfile({ ...legacy, notes: features + '\n\nattackName: Fake\nattackDamage: 999' }).actions).toEqual([])
    expect(combatProfile({ ...legacy, notes: 'A claw attack deals 2d6 damage.' })).toMatchObject({ actions: [], features: 'A claw attack deals 2d6 damage.', statBlock: null })
  })

  it('wires immutable library snapshot metadata to new combatants', () => {
    const [ref] = db.importSessionReferences(sessionId, [{ referenceType: 'adversary', sourceSlug: 'raider', label: 'Library Raider', details: features, statBlock: stats, maxHp: 6, maxStress: 2, armorSlots: 0, evasion: 12, thresholdMajor: 6, thresholdSevere: 10 }])
    expect(combatProfile(addReferenceCombatant(db, sessionId, ref!.id))).toMatchObject({ statBlock: stats, features, actions: [{ name: 'Claws' }] })
  })

  it('rolls attack and damage once on hit without changing HP or timeline until Apply', () => {
    const { record, roll } = automated()
    expect(record).toMatchObject({ status: 'pending', actionName: 'Claws', hit: true, attack: { total: 12, critical: false, manual: false, dice: [{ sides: 20, values: [10] }] }, damage: { total: 10, modifier: 3, dice: [{ sides: 6, values: [3, 4] }] }, after: null, resolution: null, timelineEventId: null })
    expect(roll.mock.calls.map(([sides]) => sides)).toEqual([20, 6, 6])
    expect(db.getCombatant(pc.id)?.currentHp).toBe(6)
    expect(db.getTimelineEvents(sessionId)).toEqual([])
    expect(getCombatAttack(db, record.id, sessionId)).toEqual(record)
    expect(record).toMatchObject({ fearCost: 1, fearBefore: null, fearAfter: null })
    expect(db.getCampaignFear()).toBe(6)
  })

  it('spends the default basic attack cost from the current campaign Fear only on Apply', async () => {
    const draft = automated().record
    const otherSession = db.createSession({ phase: 'run' }).id
    db.startCombat(otherSession)
    db.updateFearHope(otherSession, { fear: 2 })
    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(applied).toMatchObject({ fearCost: 1, fearBefore: 2, fearAfter: 1 })
    expect(db.getCampaignFear()).toBe(1)
    expect(db.getCombatState(otherSession)?.fear).toBe(1)
    await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(db.getCampaignFear()).toBe(1)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
  })

  it.each([0, 3, 12])('uses configured basic attack Fear cost %i including explicitly free attacks', async fearCost => {
    const attacker = db.addCombatant(sessionId, { name: 'Configured', maxHp: 6, currentHp: 6, isPlayer: false, statBlock: { ...stats, attackFearCost: fearCost } })
    expect(combatProfile(attacker).actions[0]?.fearCost).toBe(fearCost)
    const draft = createCombatAttack(db, { sessionId, attackerId: attacker.id, targetId: pc.id, actionId: 'standard' }, () => 1)
    db.updateFearHope(sessionId, { fear: fearCost })
    expect(draft.fearCost).toBe(fearCost)
    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(applied).toMatchObject({ fearCost, fearBefore: fearCost, fearAfter: 0, hit: false })
    expect(db.getCampaignFear()).toBe(0)
    expect(db.getCombatant(pc.id)?.currentHp).toBe(6)
    const content = db.getTimelineEvents(sessionId)[0]!.content
    if (fearCost === 0) expect(content).not.toContain('Fear spent')
    else expect(content).toContain(`${fearCost} Fear spent`)
  })

  it('blocks insufficient basic attack Fear without changing HP, timeline, or pending status', async () => {
    const draft = automated().record
    db.updateFearHope(sessionId, { fear: 0 })
    await expect(applyCombatAttack(db, vault, draft.id, sessionId, true)).rejects.toMatchObject({ statusCode: 409, statusMessage: 'Insufficient Fear' })
    expect(db.getCombatant(pc.id)?.currentHp).toBe(6)
    expect(db.getCampaignFear()).toBe(0)
    expect(db.getTimelineEvents(sessionId)).toEqual([])
    expect(getCombatAttack(db, draft.id, sessionId)).toMatchObject({ status: 'pending', fearBefore: null, fearAfter: null })
    db.updateFearHope(sessionId, { fear: 1 })
    await applyCombatAttack(db, vault, draft.id, sessionId, true)
    expect(db.getCampaignFear()).toBe(0)
  })

  it('keeps player attacks free even when the campaign Fear pool is empty', async () => {
    db.updateFearHope(sessionId, { fear: 0 })
    const draft = manual(6)
    expect(draft.fearCost).toBe(0)
    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(applied).toMatchObject({ fearCost: 0, fearBefore: 0, fearAfter: 0 })
    expect(db.getCampaignFear()).toBe(0)
  })

  it('applies old pending attack records using the saved source default without changing old applied history', async () => {
    const draft = automated().record
    const stored = db.getStoredCombatAttack(draft.id, sessionId)!
    delete stored.record.fearCost
    delete stored.record.fearBefore
    delete stored.record.fearAfter
    db.saveCombatAttack(stored)
    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(applied).toMatchObject({ fearCost: 1, fearBefore: 6, fearAfter: 5 })
    const historical = db.getStoredCombatAttack(draft.id, sessionId)!
    delete historical.record.fearCost
    delete historical.record.fearBefore
    delete historical.record.fearAfter
    db.saveCombatAttack(historical)
    expect(await applyCombatAttack(db, vault, draft.id, sessionId, false)).toEqual(historical.record)
    expect(db.getCampaignFear()).toBe(5)
  })

  it.each([-1, 13, 1.5, '1', null])('rejects malformed saved basic attack Fear cost %s', attackFearCost => {
    const attacker = db.addCombatant(sessionId, { name: 'Malformed', maxHp: 6, currentHp: 6, isPlayer: false, statBlock: { ...stats, attackFearCost } })
    expect(() => createCombatAttack(db, { sessionId, attackerId: attacker.id, targetId: pc.id, actionId: 'standard' })).toThrow('Invalid standard attack Fear cost')
  })

  it.each([
    ['advantage', [1, 15, 2, 3], 17, true],
    ['disadvantage', [15, 1], 3, false],
    ['normal', [9], 11, false],
  ] as const)('uses extra d20 selection for %s and rolls no damage on a miss', (advantage, values, total, hit) => {
    const { record, roll } = automated([...values], advantage)
    expect(record.attack.total).toBe(total)
    expect(record.hit).toBe(hit)
    expect(record.damage === null).toBe(!hit)
    expect(roll).toHaveBeenCalledTimes(values.length)
  })

  it('does not introduce an adversary natural20 critical or extra damage', () => {
    const { record } = automated([20, 1, 1])
    expect(record.attack.critical).toBe(false)
    expect(record.damage).toMatchObject({ total: 5, critical: false })
  })

  it('uses the threshold comparison rather than natural-die automatic hits or misses', () => {
    const accurate = db.addCombatant(sessionId, { name: 'Accurate', maxHp: 6, currentHp: 6, isPlayer: false, statBlock: { ...stats, attackModifier: 20, attackDamage: '1' } })
    const naturalOne = createCombatAttack(db, { sessionId, attackerId: accurate.id, targetId: pc.id, actionId: 'standard' }, () => 1)
    expect(naturalOne).toMatchObject({ hit: true, attack: { total: 21, critical: false } })
    const inaccurate = db.addCombatant(sessionId, { name: 'Inaccurate', maxHp: 6, currentHp: 6, isPlayer: false, statBlock: { ...stats, attackModifier: -20 } })
    const naturalTwenty = createCombatAttack(db, { sessionId, attackerId: inaccurate.id, targetId: pc.id, actionId: 'standard' }, () => 20)
    expect(naturalTwenty).toMatchObject({ hit: false, attack: { total: 0, critical: false }, damage: null })
  })

  it('supports bounded dice expressions with multiple dice/constants and signed terms', () => {
    expect(rollCombatDamage('d6 + 2d4 - d2 + 3 - 1', () => 2)).toEqual({ expression: 'd6 + 2d4 - d2 + 3 - 1', dice: [{ sides: 6, values: [2] }, { sides: 4, values: [2, 2] }, { sides: 2, values: [2] }], modifier: 2, total: 6, critical: false, manual: false })
    expect(rollCombatDamage('0').total).toBe(0)
    expect(rollCombatDamage('1-3').total).toBe(0)
    for (const expr of ['0d6', '1d0', '101d6', '1d1001', '1d6 evil', '999999999999999999']) expect(() => rollCombatDamage(expr)).toThrow()
  })

  it.each([[0, 'none', 0], [5, 'minor', 1], [6, 'major', 2], [9, 'major', 2], [10, 'severe', 3], [20, 'severe', 3]] as const)('resolves %i final manual damage as %s (%i HP), with massive damage disabled', async (damage, tier, hpLoss) => {
    const record = await applyCombatAttack(db, vault, manual(damage).id, sessionId, false)
    expect(record.resolution).toMatchObject({ tier, hpLoss, armorUsed: false })
    expect(record.after?.currentHp).toBe(6 - hpLoss)
    expect(db.getCombatant(enemy.id)?.currentHp).toBe(6 - hpLoss)
  })

  it('manual critical is automatic hit and never doubles final damage', async () => {
    const draft = manual(6, 0, true)
    expect(draft).toMatchObject({ hit: true, attack: { total: 0, critical: true, manual: true }, damage: { total: 6, critical: true, manual: true } })
    expect((await applyCombatAttack(db, vault, draft.id, sessionId, false)).after?.currentHp).toBe(4)
  })

  it.each([
    ['minor', 1],
    ['major', 2],
    ['severe', 3],
  ] as const)('records and applies a selected %s outcome without rolls', async (outcomeTier, hpLoss) => {
    const draft = createCombatAttack(db, {
      sessionId,
      attackerId: pc.id,
      targetId: enemy.id,
      outcomeTier,
    })
    expect(draft).toMatchObject({
      status: 'pending',
      hit: true,
      manualOutcomeTier: outcomeTier,
      attack: { expression: 'Selected outcome', dice: [], manual: true },
      damage: { expression: `${outcomeTier} outcome`, dice: [], manual: true },
    })

    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(applied.resolution).toMatchObject({ tier: outcomeTier, hpLoss })
    expect(applied.after?.currentHp).toBe(6 - hpLoss)
    expect(db.getTimelineEvents(sessionId)[0]?.content).toContain(`${outcomeTier} outcome`)
  })

  it('records a selected difficulty miss without damage or HP loss', async () => {
    const draft = createCombatAttack(db, {
      sessionId,
      attackerId: pc.id,
      targetId: enemy.id,
      outcomeTier: 'miss',
    })
    expect(draft).toMatchObject({ hit: false, manualOutcomeTier: 'miss', attack: { total: enemy.evasion - 1 }, damage: null })

    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(applied.resolution).toMatchObject({ tier: 'none', hpLoss: 0 })
    expect(applied.after?.currentHp).toBe(enemy.currentHp)
    expect(db.getTimelineEvents(sessionId)[0]?.content).toContain('miss · 0 HP lost')
  })

  it('applies player-confirmed armor without bookkeeping and persists only HP/conditions', async () => {
    const draft = automated().record
    const record = await applyCombatAttack(db, vault, draft.id, sessionId, true)
    expect(record.resolution).toMatchObject({ tier: 'severe', hpLoss: 2, armorUsed: true })
    expect(record.after).toMatchObject({ currentHp: 4, armorSlotsUsed: 0 })
    const saved = await vault.readEntity('pc', 'hero')
    expect(saved.body.trim()).toBe('PC biography')
    expect(saved.data).toMatchObject({ custom: 'preserved', current_hp: 4, current_stress: 2, armor_slots_used: 1, current_hope: 5 })
    expect(db.getTimelineEvents(sessionId)).toMatchObject([{ eventType: 'combat_attack', metadata: { attackId: draft.id }, content: 'Raider -> Hero · Claws · hit · 2 HP lost · Armor used · 1 Fear spent' }])
  })

  it('armor blocks minor damage completely but never consumes slots on zero damage or misses', async () => {
    for (const [die, damage, armorUsed] of [[10, '1', true], [1, '99', false], [10, '0', false]] as const) {
      const source = db.addCombatant(sessionId, { name: 'Minor attacker', maxHp: 6, currentHp: 6, isPlayer: false, statBlock: { ...stats, attackDamage: damage } })
      const draft = createCombatAttack(db, { sessionId, attackerId: source.id, targetId: pc.id, actionId: 'standard' }, () => die)
      const applied = await applyCombatAttack(db, vault, draft.id, sessionId, true)
      expect(applied.resolution).toMatchObject({ hpLoss: 0, armorUsed })
      expect(applied.after?.currentHp).toBe(6)
    }
  })

  it('records manual misses without damage or HP mutation', async () => {
    const draft = manual(99, 11)
    expect(draft).toMatchObject({ hit: false, damage: null })
    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(applied.after?.currentHp).toBe(6)
    expect(applied.resolution?.hpLoss).toBe(0)
    expect(db.getTimelineEvents(sessionId)[0]?.content).toContain('miss · 0 HP lost')
  })

  it('caps actual HP loss, records one attack event and one down event', async () => {
    db.updateCombatant(enemy.id, { currentHp: 1 })
    const record = await applyCombatAttack(db, vault, manual(10).id, sessionId, false)
    expect(record.after?.currentHp).toBe(0)
    expect(record.resolution?.hpLoss).toBe(3)
    expect(db.getTimelineEvents(sessionId).map(e => e.eventType)).toEqual(['combat_attack', 'combatant_down'])
    expect(db.getTimelineEvents(sessionId)[0]?.content).toContain('1 HP lost')
  })

  it('replays Apply without duplicating HP/armor/timeline and rejects a different armor choice', async () => {
    const id = automated().record.id
    const [first, second] = await Promise.all([applyCombatAttack(db, vault, id, sessionId, true), applyCombatAttack(db, vault, id, sessionId, true)])
    expect(second).toEqual(first)
    expect(db.getCombatant(pc.id)).toMatchObject({ currentHp: 4, armorSlotsUsed: 0 })
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
    expect(db.getCampaignFear()).toBe(5)
    await expect(applyCombatAttack(db, vault, id, sessionId, false)).rejects.toThrow('different armor choice')
  })

  it('durably retries vault failure even after database reopen without double applying', async () => {
    db.close()
    db = createDatabase(join(ROOT, 'campaign.db'))
    sessionId = db.createSession({ phase: 'run' }).id
    db.startCombat(sessionId)
    db.updateFearHope(sessionId, { fear: 6 })
    pc = db.addCombatant(sessionId, { name: 'Hero', isPlayer: true, pcSlug: 'hero', maxHp: 6, currentHp: 6, evasion: 12, thresholdMajor: 6, thresholdSevere: 10 })
    enemy = db.addCombatant(sessionId, { name: 'Raider', isPlayer: false, maxHp: 6, currentHp: 6, statBlock: stats })
    const draft = automated().record
    const write = vi.spyOn(vault, 'writeEntity').mockRejectedValueOnce(new Error('disk unavailable'))
    await expect(applyCombatAttack(db, vault, draft.id, sessionId, false)).rejects.toMatchObject({ statusCode: 503, data: { attackId: draft.id, applied: true } })
    expect(db.getCombatant(pc.id)?.currentHp).toBe(3)
    const partiallyApplied = getCombatAttack(db, draft.id, sessionId)
    expect(partiallyApplied).toMatchObject({ status: 'applied', pcSyncPending: true, after: { currentHp: 3 }, useArmor: false })
    expect(partiallyApplied).toMatchObject({ fearCost: 1, fearBefore: 6, fearAfter: 5 })
    expect(db.getCampaignFear()).toBe(5)
    db.close()
    db = createDatabase(join(ROOT, 'campaign.db'))
    expect(getCombatAttack(db, draft.id, sessionId)).toEqual(partiallyApplied)
    await expect(applyCombatAttack(db, vault, draft.id, sessionId, true)).rejects.toThrow('different armor choice')
    expect(getCombatAttack(db, draft.id, sessionId)).toEqual(partiallyApplied)
    const replay = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(replay.after?.currentHp).toBe(3)
    expect(replay.pcSyncPending).toBeUndefined()
    expect(getCombatAttack(db, draft.id, sessionId).pcSyncPending).toBeUndefined()
    const { pcSyncPending: _pending, ...canonical } = partiallyApplied
    expect(replay).toEqual(canonical)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
    expect(db.getCampaignFear()).toBe(5)
    expect((await vault.readEntity('pc', 'hero')).data.current_hp).toBe(3)
    expect(write).toHaveBeenCalledTimes(2)
    expect(db.getStoredCombatAttack(draft.id, sessionId)?.pendingPc).toBeNull()
  })

  it('keeps newer authoritative PC state when recovering a failed vault sync', async () => {
    const id = automated().record.id
    vi.spyOn(vault, 'writeEntity').mockRejectedValueOnce(new Error('disk full'))
    await expect(applyCombatAttack(db, vault, id, sessionId, false)).rejects.toThrow('vault sync failed')
    db.updateCombatant(pc.id, { currentHp: 5, currentHope: 4 })
    await applyCombatAttack(db, vault, id, sessionId, false)
    expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_hp: 5, current_hope: 5, current_stress: 2, armor_slots_used: 1 })
    expect(getCombatAttack(db, id, sessionId).after?.currentHp).toBe(3)
  })

  it('ignores untracked player resource changes in drafts without deriving Vulnerable', async () => {
    const incoming = automated().record
    db.syncPcCombatant('hero', { maxStress: 6, armorSlots: 0, currentHope: 1 })
    db.updateCombatant(pc.id, { currentStress: 6, armorSlotsUsed: 9 })
    const applied = await applyCombatAttack(db, vault, incoming.id, sessionId, true)
    expect(applied.after).toMatchObject({ currentHp: 4, currentStress: 6, armorSlotsUsed: 9, conditions: '' })
    const outgoing = manual(6)
    db.syncPcCombatant('hero', { maxStress: 8, armorSlots: 3, currentHope: 6 })
    db.updateCombatant(pc.id, { currentStress: 2, armorSlotsUsed: 1 })
    expect((await applyCombatAttack(db, vault, outgoing.id, sessionId, false)).after?.currentHp).toBe(4)
  })

  it.each(['currentHp', 'evasion', 'thresholdMajor', 'thresholdSevere', 'conditions'] as const)('still rejects a draft when tracked player %s changes', async field => {
    const draft = automated().record
    if (field === 'currentHp') db.updateCombatant(pc.id, { currentHp: 5 })
    else if (field === 'conditions') db.updateCombatant(pc.id, { conditions: 'Hidden' })
    else db.syncPcCombatant('hero', { [field]: 20 })
    await expect(applyCombatAttack(db, vault, draft.id, sessionId, true)).rejects.toThrow('Combatants changed')
    expect(getCombatAttack(db, draft.id, sessionId).status).toBe('pending')
  })

  it('recovers durable HP synchronization after physical/resource edits without overwriting external player counters', async () => {
    const draft = automated().record
    vi.spyOn(vault, 'writeEntity').mockRejectedValueOnce(new Error('disk full'))
    await expect(applyCombatAttack(db, vault, draft.id, sessionId, true)).rejects.toThrow('vault sync failed')
    const partial = getCombatAttack(db, draft.id, sessionId)
    const saved = await vault.readEntity('pc', 'hero')
    await vault.writeEntity('pc', 'hero', { ...saved.data, current_stress: 5, current_hope: 6, armor_slots_used: 7, max_hp: 10, evasion: 17 }, saved.body)
    db.syncPcCombatant('hero', { maxHp: 10, evasion: 17, thresholdMajor: 12, thresholdSevere: 20, armorSlots: 0, maxStress: 10, currentHope: 0 })
    db.updateCombatant(pc.id, { currentStress: 10, armorSlotsUsed: 99 })
    const replay = await applyCombatAttack(db, vault, draft.id, sessionId, true)
    const { pcSyncPending: _pending, ...canonical } = partial
    expect(replay).toEqual(canonical)
    expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_hp: 4, current_stress: 5, current_hope: 6, armor_slots_used: 7, max_hp: 10, evasion: 17 })
    expect(db.getCombatant(pc.id)).toMatchObject({ currentHp: 4, currentStress: 10, armorSlotsUsed: 99, currentHope: 0, conditions: '' })
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
  })

  it('preserves legacy full PC persistence for callers outside attack/direct damage', async () => {
    db.updateCombatant(pc.id, { currentStress: 4, currentHope: 1, armorSlotsUsed: 2 })
    await persistPcCombatant(vault, db.getCombatant(pc.id)!)
    expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_stress: 4, current_hope: 1, armor_slots_used: 2 })
  })

  it.each([0, 2])('direct PC damage honors manual armor with %i fully used slots and preserves untracked counters/conditions', async slots => {
    db.syncPcCombatant('hero', { armorSlots: slots })
    db.updateCombatant(pc.id, { armorSlotsUsed: slots, currentStress: 6, conditions: 'Hidden' })
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getRouterParam', () => String(sessionId))
    vi.stubGlobal('readBody', async () => ({ action: 'damage', combatantId: pc.id, damage: 10, stressDamage: 99, useArmor: true }))
    const damage = (await import('~/server/api/sessions/[id]/assist.post')).default
    const applied = await damage({ context: { db, vault } } as never)
    expect(applied).toMatchObject({ resolution: { tier: 'severe', hpLoss: 2, armorUsed: true, stressApplied: 0, stressOverflow: 0 }, combatant: { currentHp: 4, currentStress: 6, armorSlotsUsed: slots, conditions: 'Hidden' } })
    expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_hp: 4, current_stress: 2, current_hope: 5, armor_slots_used: 1, conditions: 'Hidden' })
    expect(db.getTimelineEvents(sessionId)[0]?.content).toBe('Hero: severe damage · HP 6 → 4 · Armor used')
  })

  it('direct adversary damage retains tracked Stress, overflow, Vulnerable and armor slots', async () => {
    const armored = db.addCombatant(sessionId, { name: 'Armored enemy', maxHp: 6, currentHp: 6, isPlayer: false, maxStress: 3, currentStress: 2, armorSlots: 1, thresholdMajor: 6, thresholdSevere: 10 })
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getRouterParam', () => String(sessionId))
    vi.stubGlobal('readBody', async () => ({ action: 'damage', combatantId: armored.id, damage: 6, stressDamage: 2, useArmor: true }))
    const damage = (await import('~/server/api/sessions/[id]/assist.post')).default
    const applied = await damage({ context: { db, vault } } as never)
    expect(applied).toMatchObject({ resolution: { tier: 'major', hpLoss: 2, armorUsed: true, stressApplied: 1, stressOverflow: 1 }, combatant: { currentHp: 4, currentStress: 3, armorSlotsUsed: 1, conditions: 'Vulnerable' } })
    expect(db.getTimelineEvents(sessionId)[0]?.content).toContain('Armor used')
    expect(db.getTimelineEvents(sessionId)[0]?.content).toContain('Stress 2 → 3')
  })

  it.each(['recoveries', 'single'] as const)('HP-only rest (%s) preserves externally edited player counters and does not derive Vulnerable', async shape => {
    db.updateCombatant(pc.id, { currentHp: 2, currentStress: 6, currentHope: 1, armorSlotsUsed: 2, conditions: 'Hidden' })
    const saved = await vault.readEntity('pc', 'hero')
    await vault.writeEntity('pc', 'hero', { ...saved.data, current_stress: 3, current_hope: 6, armor_slots_used: 5 }, saved.body)
    const recovery = { combatantId: pc.id, hpRecovery: 2 }
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getRouterParam', () => String(sessionId))
    vi.stubGlobal('readBody', async () => ({ action: 'rest', kind: 'short', ...(shape === 'recoveries' ? { recoveries: [recovery] } : recovery) }))
    const assist = (await import('~/server/api/sessions/[id]/assist.post')).default
    await assist({ context: { db, vault } } as never)
    expect(db.getCombatant(pc.id)).toMatchObject({ currentHp: 4, currentStress: 6, currentHope: 1, armorSlotsUsed: 2, conditions: 'Hidden' })
    expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_hp: 4, current_stress: 3, current_hope: 6, armor_slots_used: 5, conditions: 'Hidden' })
    expect(db.getTimelineEvents(sessionId)[0]?.content).toBe('Short rest completed · Hero HP 2 → 4')
  })

  it.each([0, 1])('preserves legacy rest resource recovery when explicitly supplied (%i)', async amount => {
    db.updateCombatant(pc.id, { currentHp: 2, currentStress: 6, currentHope: 1, armorSlotsUsed: 2, conditions: 'Vulnerable' })
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getRouterParam', () => String(sessionId))
    vi.stubGlobal('readBody', async () => ({ action: 'rest', kind: 'long', recoveries: [{ combatantId: pc.id, hpRecovery: 2, stressRecovery: amount, armorRepair: amount }] }))
    const assist = (await import('~/server/api/sessions/[id]/assist.post')).default
    await assist({ context: { db, vault } } as never)
    expect(db.getCombatant(pc.id)).toMatchObject({ currentHp: 4, currentStress: 6 - amount, armorSlotsUsed: 2 - amount, conditions: amount ? '' : 'Vulnerable' })
    expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_hp: 4, current_stress: 6 - amount, current_hope: 1, armor_slots_used: 2 - amount })
  })

  it.each([{ currentHp: 4 }, { conditions: 'Restrained' }])('PC direct edits %j preserve newer vault resources and persist only requested fields', async updates => {
    db.updateCombatant(pc.id, { currentStress: 6, currentHope: 1, armorSlotsUsed: 2, conditions: 'Hidden' })
    const saved = await vault.readEntity('pc', 'hero')
    await vault.writeEntity('pc', 'hero', { ...saved.data, current_hp: 3, current_stress: 4, current_hope: 6, armor_slots_used: 5, conditions: 'External condition' }, saved.body)
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getRouterParam', () => String(pc.id))
    vi.stubGlobal('readBody', async () => updates)
    const edit = (await import('~/server/api/combat/combatants/[id].put')).default
    const updated = await edit({ context: { db, vault } } as never)
    expect(updated).toMatchObject({ currentStress: 6, currentHope: 1, armorSlotsUsed: 2, conditions: 'conditions' in updates ? 'Restrained' : 'Hidden' })
    const persisted = await vault.readEntity('pc', 'hero')
    expect(persisted.data).toMatchObject({ current_hp: 'currentHp' in updates ? 4 : 3, current_stress: 4, current_hope: 6, armor_slots_used: 5, conditions: 'conditions' in updates ? 'Restrained' : 'External condition' })
    expect(updated.conditions).not.toContain('Vulnerable')
  })

  it.each([
    [{ currentStress: 3 }, { current_stress: 3, current_hope: 6, armor_slots_used: 5 }],
    [{ currentHope: 2 }, { current_stress: 4, current_hope: 2, armor_slots_used: 5 }],
    [{ armorSlotsUsed: 1 }, { current_stress: 4, current_hope: 6, armor_slots_used: 1 }],
  ])('explicit PC resource edit %j leaves other vault resources untouched', async (updates, expected) => {
    const saved = await vault.readEntity('pc', 'hero')
    await vault.writeEntity('pc', 'hero', { ...saved.data, current_hp: 3, current_stress: 4, current_hope: 6, armor_slots_used: 5 }, saved.body)
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getRouterParam', () => String(pc.id))
    vi.stubGlobal('readBody', async () => updates)
    const edit = (await import('~/server/api/combat/combatants/[id].put')).default
    await edit({ context: { db, vault } } as never)
    expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_hp: 3, ...expected })
  })

  it('restores failed PC persistence even when combat ends and the original actor is removed', async () => {
    const id = automated().record.id
    vi.spyOn(vault, 'writeEntity').mockRejectedValueOnce(new Error('disk full'))
    await expect(applyCombatAttack(db, vault, id, sessionId, false)).rejects.toThrow('vault sync failed')
    db.endCombat(sessionId)
    db.removeCombatant(pc.id)
    db.removeCombatant(enemy.id)
    const retry = await applyCombatAttack(db, vault, id, sessionId, false)
    expect(retry.after?.currentHp).toBe(3)
    expect((await vault.readEntity('pc', 'hero')).data.current_hp).toBe(3)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
  })

  it('detects stale drafts after target changes, attacker changes, and end/restart', async () => {
    const targetDraft = manual(6)
    db.updateCombatant(enemy.id, { conditions: 'Hidden' })
    await expect(applyCombatAttack(db, vault, targetDraft.id, sessionId, false)).rejects.toThrow('Combatants changed')
    const attackerDraft = manual(6)
    db.updateCombatant(pc.id, { conditions: 'Hidden' })
    await expect(applyCombatAttack(db, vault, attackerDraft.id, sessionId, false)).rejects.toThrow('Combatants changed')
    const generationDraft = manual(6)
    const generation = db.getCombatGeneration(sessionId)
    db.endCombat(sessionId)
    await expect(applyCombatAttack(db, vault, generationDraft.id, sessionId, false)).rejects.toThrow('not active')
    db.startCombat(sessionId)
    expect(db.getCombatGeneration(sessionId)).toBe(generation + 1)
    await expect(applyCombatAttack(db, vault, generationDraft.id, sessionId, false)).rejects.toThrow('earlier combat')
    expect(db.getTimelineEvents(sessionId)).toEqual([])
  })

  it.each([0, 2])('allows player-confirmed armor with %i stale available/fully used slots', async slots => {
    db.syncPcCombatant('hero', { armorSlots: slots })
    db.updateCombatant(pc.id, { armorSlotsUsed: slots })
    const draft = automated().record
    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, true)
    expect(applied.resolution).toMatchObject({ hpLoss: 2, armorUsed: true })
    expect(db.getCombatant(pc.id)).toMatchObject({ currentHp: 4, armorSlots: slots, armorSlotsUsed: slots })
    expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_hp: 4, current_stress: 2, current_hope: 5, armor_slots_used: 1 })
  })

  it('still rejects unavailable adversary armor and consumes available adversary slots', async () => {
    const unavailable = manual(10)
    await expect(applyCombatAttack(db, vault, unavailable.id, sessionId, true)).rejects.toThrow('No armor slots')
    expect(db.getCombatant(enemy.id)?.currentHp).toBe(6)
    const armored = db.addCombatant(sessionId, { name: 'Armored enemy', maxHp: 6, currentHp: 6, isPlayer: false, evasion: 12, thresholdMajor: 6, thresholdSevere: 10, armorSlots: 1 })
    const draft = createCombatAttack(db, { sessionId, attackerId: pc.id, targetId: armored.id, attackTotal: 12, damage: 10 })
    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, true)
    expect(applied.after).toMatchObject({ currentHp: 4, armorSlotsUsed: 1 })
    const exhausted = createCombatAttack(db, { sessionId, attackerId: pc.id, targetId: armored.id, attackTotal: 12, damage: 10 })
    await expect(applyCombatAttack(db, vault, exhausted.id, sessionId, true)).rejects.toThrow('No armor slots')
  })

  it('history survives end/replacement and deleted combatants, including idempotent applied replay', async () => {
    const draft = manual(6)
    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    const pending = manual(6)
    db.endCombat(sessionId)
    db.removeCombatant(enemy.id)
    db.startCombat(sessionId)
    db.addCombatant(sessionId, { name: 'Replacement', maxHp: 5, currentHp: 5, isPlayer: false })
    expect(getCombatAttack(db, applied.id, sessionId)).toEqual(applied)
    expect(getCombatAttack(db, pending.id, sessionId)).toEqual(pending)
    expect(await applyCombatAttack(db, vault, applied.id, sessionId, false)).toEqual(applied)
    await expect(applyCombatAttack(db, vault, pending.id, sessionId, false)).rejects.toThrow('not found')
  })

  it('snapshots exact-name duplicate ordinals for both participants and retains them after copies disappear', async () => {
    const secondEnemy = db.addCombatant(sessionId, { name: enemy.name, maxHp: 6, currentHp: 6, isPlayer: false, evasion: 12, thresholdMajor: 6, thresholdSevere: 10, statBlock: stats })
    const secondPc = db.addCombatant(sessionId, { name: pc.name, maxHp: 6, currentHp: 6, isPlayer: true })
    const roster = db.getCombatants(sessionId)
    const enemyOrdinal = roster.filter(item => item.name === enemy.name).findIndex(item => item.id === secondEnemy.id) + 1
    const pcOrdinal = roster.filter(item => item.name === pc.name).findIndex(item => item.id === pc.id) + 1
    const draft = createCombatAttack(db, { sessionId, attackerId: pc.id, targetId: secondEnemy.id, attackTotal: 12, damage: 6 })
    expect(draft.attacker.name).toBe(`Hero ${pcOrdinal}`)
    expect(draft.target.name).toBe(`Raider ${enemyOrdinal}`)
    db.removeCombatant(enemy.id)
    db.removeCombatant(secondPc.id)
    const applied = await applyCombatAttack(db, vault, draft.id, sessionId, false)
    expect(applied.after?.name).toBe(draft.target.name)
    expect(db.getCombatant(secondEnemy.id)?.name).toBe('Raider')
    expect(db.getTimelineEvents(sessionId)[0]?.content).toBe(`${draft.attacker.name} -> ${draft.target.name} · Attack · hit · 2 HP lost`)
    db.removeCombatant(secondEnemy.id)
    expect(getCombatAttack(db, draft.id, sessionId)).toEqual(applied)
  })

  it('does not disambiguate distinct names or trust client-supplied display names', () => {
    db.addCombatant(sessionId, { name: 'raider', maxHp: 6, currentHp: 6, isPlayer: false })
    const draft = createCombatAttack(db, { sessionId, attackerId: pc.id, targetId: enemy.id, attackTotal: 12, damage: 6, attackerName: 'Forged', targetName: 'Forged' } as never)
    expect(draft.attacker.name).toBe('Hero')
    expect(draft.target.name).toBe('Raider')
  })

  it('validates sessions, IDs, opposing sides, self, active/down state, and unsupported quick enemies', () => {
    const input = { sessionId, attackerId: pc.id, targetId: enemy.id, attackTotal: 12, damage: 6 }
    expect(() => createCombatAttack(db, { ...input, targetId: pc.id })).toThrow('yourself')
    const ally = db.addCombatant(sessionId, { name: 'Ally', maxHp: 6, currentHp: 6, isPlayer: true })
    expect(() => createCombatAttack(db, { ...input, targetId: ally.id })).toThrow('opposing-side')
    expect(() => createCombatAttack(db, { ...input, targetId: 999 })).toThrow('not found')
    const otherSession = db.createSession().id
    const other = db.addCombatant(otherSession, { name: 'Other', maxHp: 6, currentHp: 6, isPlayer: false })
    expect(() => createCombatAttack(db, { ...input, targetId: other.id })).toThrow('this session')
    expect(() => createCombatAttack(db, { ...input, sessionId: 999 })).toThrow('Session not found')
    db.updateCombatant(enemy.id, { currentHp: 0 })
    expect(() => createCombatAttack(db, input)).toThrow('Down combatants')
    db.updateCombatant(enemy.id, { currentHp: 6 })
    const quick = db.addCombatant(sessionId, { name: 'Quick', maxHp: 6, currentHp: 6, isPlayer: false, notes: 'Manual GM reference' })
    expect(combatProfile(quick)).toMatchObject({ actions: [], features: 'Manual GM reference' })
    expect(() => createCombatAttack(db, { sessionId, attackerId: quick.id, targetId: pc.id, actionId: 'standard' })).toThrow('no supported')
    db.endCombat(sessionId)
    expect(() => createCombatAttack(db, input)).toThrow('not active')
    for (const id of [0, -1, 1.5, NaN, {}, '', '1.1']) expect(() => combatId(id)).toThrow('Invalid')
  })

  it('rejects spoofed adversary totals/damage/crit and malformed manual input', () => {
    const auto = { sessionId, attackerId: enemy.id, targetId: pc.id, actionId: 'standard' }
    for (const spoof of [{ damage: 500 }, { attackTotal: 30 }, { critical: true }, { actionName: 'Fake' }]) expect(() => createCombatAttack(db, { ...auto, ...spoof })).toThrow('server')
    expect(() => createCombatAttack(db, { ...auto, actionId: 'feature' })).toThrow('standard')
    expect(() => createCombatAttack(db, { ...auto, advantage: 'invalid' as never })).toThrow('advantage')
    const input = { sessionId, attackerId: pc.id, targetId: enemy.id, attackTotal: 12, damage: 6 }
    for (const invalid of [{ attackTotal: undefined }, { attackTotal: 1.5 }, { damage: -1 }, { damage: '6' }, { critical: 'true' }, { actionName: 20 }]) expect(() => createCombatAttack(db, { ...input, ...invalid } as never)).toThrow()
  })

  it('isolates history by session/campaign database', () => {
    const record = manual(6)
    expect(() => getCombatAttack(db, record.id, db.createSession().id)).toThrow('not found')
    const other = createDatabase(':memory:')
    try {
      other.createSession()
      expect(() => getCombatAttack(other, record.id, sessionId)).toThrow('not found')
    } finally { other.close() }
  })

  it('rolls back HP, armor, status, and timeline together if the transaction fails', async () => {
    const draft = automated().record
    vi.spyOn(db, 'addTimelineEvent').mockImplementationOnce(() => { throw new Error('timeline failure') })
    await expect(applyCombatAttack(db, vault, draft.id, sessionId, true)).rejects.toThrow('timeline failure')
    expect(db.getCombatant(pc.id)).toMatchObject({ currentHp: 6, armorSlotsUsed: 0 })
    expect(getCombatAttack(db, draft.id, sessionId).status).toBe('pending')
    expect(db.getTimelineEvents(sessionId)).toEqual([])
    expect(db.getCampaignFear()).toBe(6)
    await applyCombatAttack(db, vault, draft.id, sessionId, true)
    expect(db.getCombatant(pc.id)).toMatchObject({ currentHp: 4, armorSlotsUsed: 0 })
    expect(db.getCampaignFear()).toBe(5)
  })

  it('serves the four API contracts and ignores forged Apply rolls', async () => {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    let body: unknown = { sessionId, attackerId: pc.id, targetId: enemy.id, attackTotal: 12, damage: 6 }
    let query: Record<string, unknown> = { sessionId: String(sessionId) }
    let id = '1'
    vi.stubGlobal('readBody', async () => body)
    vi.stubGlobal('getQuery', () => query)
    vi.stubGlobal('getRouterParam', () => id)
    const profiles = (await import('~/server/api/combat/profiles.get')).default
    const create = (await import('~/server/api/combat/attacks/index.post')).default
    const get = (await import('~/server/api/combat/attacks/[id].get')).default
    const apply = (await import('~/server/api/combat/attacks/[id]/apply.post')).default
    const event = { context: { db, vault } } as never
    expect(profiles(event)).toHaveLength(2)
    const draft = await create(event)
    id = String(draft.id)
    expect(get(event)).toEqual(draft)
    body = { sessionId, useArmor: false, damage: 999, attackTotal: 999 }
    const applied = await apply(event)
    expect(applied.damage?.total).toBe(6)
    expect(applied.after?.currentHp).toBe(4)
    expect(get(event)).toEqual(applied)
    const pcDraft = automated().record
    id = String(pcDraft.id)
    body = { sessionId, useArmor: true }
    vi.spyOn(vault, 'writeEntity').mockRejectedValueOnce(new Error('disk full'))
    await expect(apply(event)).rejects.toMatchObject({ statusCode: 503 })
    const recovery = get(event)
    expect(recovery).toMatchObject({ status: 'applied', pcSyncPending: true, useArmor: true })
    const recovered = await apply(event)
    expect(recovered.pcSyncPending).toBeUndefined()
    expect(get(event)).toEqual(recovered)
    expect(recovered.attack).toEqual(recovery.attack)
    expect(recovered.damage).toEqual(recovery.damage)
    expect(recovered.resolution).toEqual(recovery.resolution)
    expect(recovered.timelineEventId).toBe(recovery.timelineEventId)
    query = { sessionId: 'bad' }
    expect(() => get(event)).toThrow('Invalid sessionId')
    body = { sessionId, useArmor: 'yes' }
    await expect(apply(event)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('migrates a pre-feature active encounter without changing exact combatant/state shapes', () => {
    const path = join(ROOT, 'legacy.db')
    const sqlite = new BetterSqlite3(path)
    sqlite.exec(`
      CREATE TABLE combatants (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER NOT NULL, name TEXT NOT NULL, initiative INTEGER NOT NULL DEFAULT 0, max_hp INTEGER NOT NULL, current_hp INTEGER NOT NULL, conditions TEXT NOT NULL DEFAULT '', is_player INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE combat_state (session_id INTEGER PRIMARY KEY, round INTEGER NOT NULL DEFAULT 1, turn_index INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 0);
      INSERT INTO combat_state VALUES (1, 2, 0, 1);
    `)
    sqlite.close()
    const migrated = createDatabase(path)
    try {
      expect(migrated.getCombatState(1)).toMatchObject({ active: true, round: 2 })
      expect(migrated.getCombatState(1)).not.toHaveProperty('generation')
      const combatant = migrated.addCombatant(1, { name: 'Legacy', maxHp: 4, currentHp: 4, isPlayer: false })
      expect(combatant).not.toHaveProperty('statBlock')
      expect(combatant).not.toHaveProperty('features')
      expect(migrated.getCombatGeneration(1)).toBe(0)
      migrated.startCombat(1)
      expect(migrated.getCombatGeneration(1)).toBe(1)
    } finally { migrated.close() }
  })
})
