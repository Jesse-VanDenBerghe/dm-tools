import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import BetterSqlite3 from 'better-sqlite3'
import { createError } from 'h3'
import { createDatabase, type Database } from '~/server/utils/db'
import { VaultService } from '~/server/utils/vault'
import { addReferenceCombatant, startSceneCombat } from '~/server/utils/combatRoster'
import { pullEncounterReference, pullSceneReferences } from '~/server/utils/encounterRoster'
import { ADVERSARY_ROLES, ATTACK_RANGES, ENCOUNTER_ENTITY_TYPES, ENVIRONMENT_TYPES } from '~/types/daggerheart'
import { ENTITY_TYPES, DEFAULT_ENTITY_PATHS } from '~/server/utils/entityTypes'

const ROOT = join(__dirname, '__encounter-libraries-test__')
const FEATURES = '# Description\n\n## Features\n\n### Ambush — Passive\nStrike from cover.\n\n### Claws — Action\nDeal damage.\n\n### Retaliate — Reaction\nStrike back.'
const adversary = {
  name: 'Marsh Raider', tier: 1, role: 'skulk', difficulty: 10,
  maxHp: 6, maxStress: 3, thresholdMajor: 6, thresholdSevere: 10,
  attackModifier: -2, attackName: 'Claws', attackRange: 'melee',
  attackDamage: '2d10 + 3', attackDamageType: 'physical',
  motivesTactics: 'Ambush travelers', experiences: 'Stealth +2',
  tags: ['marsh'], status: 'ready', customMetadata: { treasure: 'coin' },
}
const environment = {
  name: 'Flooded Trail', tier: 1, environmentType: 'traversal',
  difficulty: 10, impulses: 'Separate travelers', potentialAdversaries: 'Marsh raiders',
}

describe('encounter vault libraries and snapshots', () => {
  let vault: VaultService
  let db: Database
  let sessionId: number

  beforeEach(async () => {
    mkdirSync(ROOT, { recursive: true })
    vault = new VaultService(join(ROOT, 'vault'))
    db = createDatabase(':memory:')
    sessionId = db.createSession({ phase: 'prep' }).id
    await vault.writeEntity('adversary', 'raider', { ...adversary }, FEATURES)
    await vault.writeEntity('environment', 'trail', { ...environment }, FEATURES)
  })

  afterEach(() => {
    db.close()
    vi.unstubAllGlobals()
    rmSync(ROOT, { recursive: true, force: true })
  })

  it('registers entity paths and shared choices and searches the full library body', async () => {
    expect(DEFAULT_ENTITY_PATHS.adversary).toBe('world/adversaries')
    expect(DEFAULT_ENTITY_PATHS.environment).toBe('world/environments')
    expect(ENTITY_TYPES).toEqual(expect.arrayContaining([...ENCOUNTER_ENTITY_TYPES]))
    expect(ADVERSARY_ROLES).toContain('solo')
    expect(ENVIRONMENT_TYPES).toContain('event')
    expect(ATTACK_RANGES).toContain('very far')
    expect((await vault.search('Retaliate')).map(item => item.entityType)).toEqual(['adversary', 'environment'])
    expect(await vault.readEntityByName('adversary', 'Marsh Raider')).toMatchObject({ slug: 'raider' })
  })

  it.each([
    ['tier', 0], ['tier', 5], ['tier', '1'], ['difficulty', -1],
    ['maxHp', -1], ['maxStress', 1.5], ['thresholdSevere', 5],
    ['attackModifier', '2'], ['role', 'tank'], ['attackRange', 'near'],
    ['attackDamage', 'lots'], ['attackDamage', '0d6'], ['attackDamage', '2d0'], ['attackDamageType', 'fire'],
    ['attackName', null], ['attackDamage', null], ['motivesTactics', null], ['experiences', []],
    ['tags', 'marsh'], ['status', 1],
    ['attackFearCost', -1], ['attackFearCost', 13], ['attackFearCost', 1.5],
    ['attackFearCost', '1'], ['attackFearCost', null],
  ])('rejects invalid adversary %s=%s without changing the original', async (field, value) => {
    await expect(vault.writeEntity('adversary', 'raider', { [field]: value })).rejects.toMatchObject({ statusCode: 400 })
    expect((await vault.readEntity('adversary', 'raider')).data[field]).toEqual(field === 'attackFearCost' ? 1 : adversary[field as keyof typeof adversary])
  })

  it('requires complete templates, validates environments, but permits empty freeform fields and legacy entities', async () => {
    await expect(vault.writeEntity('adversary', 'incomplete', { name: 'Incomplete' }, '')).rejects.toMatchObject({ statusCode: 400 })
    await expect(vault.writeEntity('environment', 'trail', { environmentType: 'combat' })).rejects.toMatchObject({ statusCode: 400 })
    await expect(vault.writeEntity('environment', 'trail', { impulses: 4 })).rejects.toMatchObject({ statusCode: 400 })
    await vault.writeEntity('environment', 'trail', { impulses: '', potentialAdversaries: '' })
    await vault.writeEntity('adversary', 'raider', { role: 'minion', attackDamage: '1' })
    await vault.writeEntity('adversary', 'placeholder', { ...adversary, name: 'Placeholder', maxHp: 0, attackName: '', attackDamage: '' }, '')
    await vault.writeEntity('npc', 'legacy', { name: 'Legacy' }, '')
    await vault.writeEntity('scene', 'legacy-scene', { name: 'Old Scene' }, 'Old body')
  })

  it('normalizes omitted basic attack Fear to 1 and preserves configurable 0', async () => {
    expect((await vault.readEntity('adversary', 'raider')).data.attackFearCost).toBe(1)
    await vault.writeEntity('adversary', 'raider', { attackFearCost: 0 })
    expect((await vault.readEntity('adversary', 'raider')).data.attackFearCost).toBe(0)
    const [reference] = await pullEncounterReference(db, vault, sessionId, 'adversary', 'raider')
    expect(reference?.statBlock?.attackFearCost).toBe(0)
  })

  it('merges template updates and renames while preserving slug, body, and unknown metadata', async () => {
    const original = await vault.readEntity('adversary', 'raider')
    await vault.writeEntity('adversary', 'raider', { name: 'Renamed Raider', slug: 'wrong', difficulty: 12 })
    const updated = await vault.readEntity('adversary', 'raider')
    expect(updated).toMatchObject({ slug: 'raider', body: original.body, data: { name: 'Renamed Raider', difficulty: 12, slug: 'raider', customMetadata: { treasure: 'coin' } } })
    expect(await vault.listEntities('adversary')).toHaveLength(1)
  })

  it('persists scene attachments independently of beats and preserves other scene data/body', async () => {
    await vault.writeEntity('scene', 'ambush', { name: 'Ambush', custom: 'keep' }, FEATURES)
    const original = await vault.readEntity('scene', 'ambush')
    await vault.writeEntity('scene', 'ambush', { adversaries: [{ slug: 'raider', count: 3 }], environments: ['trail'] })
    expect(await vault.readEntity('scene', 'ambush')).toMatchObject({
      body: original.body, data: { custom: 'keep', adversaries: [{ slug: 'raider', count: 3 }], environments: ['trail'] },
    })
    expect(db.getSceneBeats('ambush')).toEqual([])
  })

  it.each([0, -1, 1.5, 101, '2', null])('rejects invalid scene attachment count %s', async count => {
    await expect(vault.writeEntity('scene', 'bad', { name: 'Bad', adversaries: [{ slug: 'raider', count }] }, '')).rejects.toMatchObject({ statusCode: 400 })
  })

  it('rejects malformed attachments and missing or wrong-type templates', async () => {
    for (const data of [
      { adversaries: 'raider' }, { adversaries: [null] },
      { environments: [{}] }, { environments: 'trail' },
    ]) {
      await expect(vault.writeEntity('scene', 'bad', { name: 'Bad', ...data }, '')).rejects.toMatchObject({ statusCode: 400 })
    }
    await expect(vault.writeEntity('scene', 'bad', { name: 'Bad', adversaries: [{ slug: 'trail', count: 1 }] }, '')).rejects.toMatchObject({ statusCode: 404 })
    await expect(vault.writeEntity('scene', 'bad', { name: 'Bad', environments: ['missing'] }, '')).rejects.toMatchObject({ statusCode: 404 })
  })

  it('creates independent snapshots, preserves every stat and full body, and maps difficulty to evasion', async () => {
    const refs = await pullEncounterReference(db, vault, sessionId, 'adversary', 'raider', 2)
    expect(new Set(refs.map(ref => ref.id)).size).toBe(2)
    const entity = await vault.readEntity('adversary', 'raider')
    expect(refs[0]).toMatchObject({
      referenceType: 'adversary', label: adversary.name, details: entity.body,
      sourceEntitySlug: 'raider', sourceSceneSlug: null, statBlock: entity.data,
      maxHp: 6, maxStress: 3, armorSlots: 0, evasion: 10, thresholdMajor: 6, thresholdSevere: 10,
    })
    refs[0].statBlock!.name = 'Local mutation'
    expect(refs[1].statBlock!.name).toBe(adversary.name)
    await vault.writeEntity('adversary', 'raider', { name: 'Changed', maxHp: 99 }, 'New body')
    expect(db.listSessionReferences(sessionId)[0]).toMatchObject({ maxHp: 6, details: entity.body, statBlock: { name: adversary.name } })
    expect((await pullEncounterReference(db, vault, sessionId, 'environment', 'trail'))[0]).toMatchObject({ maxHp: 0, maxStress: 0, evasion: 10 })
    await expect(pullEncounterReference(db, vault, sessionId, 'environment', 'trail', 2)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('imports scene counts idempotently, tops up increased counts, and isolates sessions/scenes/manual pulls', async () => {
    await vault.writeEntity('scene', 'ambush', { name: 'Ambush', adversaries: [{ slug: 'raider', count: 2 }], environments: ['trail', 'trail'] }, '')
    const initial = await pullSceneReferences(db, vault, sessionId, 'ambush')
    expect(initial).toHaveLength(3)
    expect(await pullSceneReferences(db, vault, sessionId, 'ambush')).toEqual(initial)
    await vault.writeEntity('scene', 'ambush', { adversaries: [{ slug: 'raider', count: 3 }] })
    expect(await pullSceneReferences(db, vault, sessionId, 'ambush')).toHaveLength(4)
    expect(db.listSessionReferences(sessionId)).toHaveLength(4)
    await pullEncounterReference(db, vault, sessionId, 'adversary', 'raider')
    expect(db.listSessionReferences(sessionId)).toHaveLength(5)
    const nextSession = db.createSession({ phase: 'prep' }).id
    expect(await pullSceneReferences(db, vault, nextSession, 'ambush')).toHaveLength(4)
    await vault.writeEntity('scene', 'other', { name: 'Other', adversaries: [{ slug: 'raider', count: 1 }] }, '')
    expect(await pullSceneReferences(db, vault, sessionId, 'other')).toHaveLength(1)
  })

  it('validates every template before importing anything and rolls back multi-insert failures', async () => {
    await vault.writeEntity('scene', 'ambush', { name: 'Ambush', adversaries: [{ slug: 'raider', count: 2 }], environments: ['trail'] }, '')
    await vault.deleteEntity('environment', 'trail')
    await expect(pullSceneReferences(db, vault, sessionId, 'ambush')).rejects.toMatchObject({ statusCode: 404 })
    expect(db.listSessionReferences(sessionId)).toEqual([])
    expect(() => db.importSessionReferences(sessionId, [
      { referenceType: 'adversary', label: 'Valid' },
      { referenceType: 'adversary', label: 'Invalid', statBlock: { impossibleJson: BigInt(1) } },
    ])).toThrow()
    expect(db.listSessionReferences(sessionId)).toEqual([])
  })

  it('transfers full immutable stat notes to combat and rejects environments and cross-session references', async () => {
    const [ref] = await pullEncounterReference(db, vault, sessionId, 'adversary', 'raider')
    expect(() => addReferenceCombatant(db, sessionId, ref.id)).toThrow('Combat is not active')
    db.ensureCombatState(sessionId)
    expect(() => addReferenceCombatant(db, sessionId, ref.id)).toThrow('Combat is not active')
    db.startCombat(sessionId)
    const combatant = addReferenceCombatant(db, sessionId, ref.id)
    expect(combatant).toMatchObject({ name: adversary.name, maxHp: 6, currentHp: 6, maxStress: 3, evasion: 10, thresholdMajor: 6, thresholdSevere: 10 })
    for (const text of ['tier: 1', 'role: skulk', 'difficulty: 10', 'attackModifier: -2', 'attackName: Claws', 'motivesTactics: Ambush travelers', 'experiences: Stealth +2', 'Retaliate — Reaction']) expect(combatant.notes).toContain(text)
    db.updateCombatant(combatant.id, { currentHp: 1 })
    expect(db.listSessionReferences(sessionId)[0].maxHp).toBe(6)
    expect((await vault.readEntity('adversary', 'raider')).data.maxHp).toBe(6)
    const [env] = await pullEncounterReference(db, vault, sessionId, 'environment', 'trail')
    expect(() => addReferenceCombatant(db, sessionId, env.id)).toThrow('Only adversaries')
    expect(() => addReferenceCombatant(db, db.createSession({ phase: 'prep' }).id, ref.id)).toThrow('Session reference not found')
  })

  it('retains quick-created references with nullable source and snapshot fields', () => {
    expect(db.createSessionReference(sessionId, { referenceType: 'adversary', label: 'Quick', details: 'Notes' })).toMatchObject({
      sourceEntitySlug: null, sourceSceneSlug: null, statBlock: null,
    })
  })

  it('exposes assist pull and combat referenceId response contracts', async () => {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getRouterParam', () => String(sessionId))
    vi.stubGlobal('createError', createError)
    let body: Record<string, unknown> = { action: 'reference-pull', entityType: 'adversary', entitySlug: 'raider', count: 2 }
    vi.stubGlobal('readBody', async () => body)
    const assist = (await import('~/server/api/sessions/[id]/assist.post')).default
    const event = { context: { db, vault } }
    const result = await assist(event as never) as { references: Array<{ id: number }> }
    expect(result.references).toHaveLength(2)
    body = { sessionId, referenceId: result.references[0].id }
    const combat = (await import('~/server/api/combat/combatants.post')).default
    await expect(combat(event as never)).rejects.toMatchObject({ statusCode: 409 })
    body = { sessionId }
    const start = (await import('~/server/api/combat/index.post')).default
    expect(await start(event as never)).toMatchObject({ state: { active: true }, combatants: [] })
    body = { sessionId, referenceId: result.references[0].id }
    expect(await combat(event as never)).toMatchObject({ name: adversary.name, notes: expect.stringContaining('Claws — Action') })
    body = { action: 'reference-pull', entityType: 'npc', entitySlug: 'raider' }
    await expect(assist(event as never)).rejects.toMatchObject({ statusCode: 400 })
    body = { action: 'reference-pull', entityType: 'adversary', entitySlug: 'raider', count: null }
    await expect(assist(event as never)).rejects.toMatchObject({ statusCode: 400 })
    await vault.writeEntity('scene', 'ambush', { name: 'Ambush', adversaries: [{ slug: 'raider', count: 2 }], environments: ['trail'] }, '')
    body = { action: 'scene-references-pull', sceneSlug: 'ambush' }
    const sceneResult = await assist(event as never) as { references: Array<{ id: number }> }
    expect(sceneResult.references).toHaveLength(3)
    expect(await assist(event as never)).toEqual(sceneResult)
    vi.stubGlobal('getQuery', () => ({}))
    const refresh = (await import('~/server/api/sessions/[id]/assist.get')).default
    expect(refresh(event as never)).toMatchObject({
      references: expect.arrayContaining([expect.objectContaining({ sourceSceneSlug: 'ambush', statBlock: expect.objectContaining({ role: 'skulk' }) })]),
    })
  })

  it('pulls an NPC stat block into the roster as an NPC copy', async () => {
    const { role, ...stats } = adversary
    await vault.writeEntity('npc', 'reeve', { ...stats, name: 'Reeve', combatRole: role, disposition: 'grumpy' }, 'Story prose')
    const [reference] = await pullEncounterReference(db, vault, sessionId, 'adversary', 'reeve', 1, 'npc')
    expect(reference).toMatchObject({ referenceType: 'adversary', label: 'Reeve', sourceType: 'npc', sourceEntitySlug: 'reeve', maxHp: 6, details: '' })
    expect(reference.statBlock).not.toHaveProperty('disposition')
  })

  it('starts a fresh scene combat with exact adversary counts, isolated environments, and preserved party state', async () => {
    await vault.writeEntity('scene', 'ambush', { name: 'Ambush', adversaries: [{ slug: 'raider', count: 2 }], environments: ['trail'] }, '')
    await vault.writeEntity('pc', 'hero', { name: 'Hero', max_hp: 8, max_stress: 4, armor_slots: 2, evasion: 12 }, '')
    const pc = db.addCombatant(sessionId, { name: 'Hero', maxHp: 8, currentHp: 4, maxStress: 4, currentStress: 2, armorSlots: 2, armorSlotsUsed: 1, conditions: 'Poisoned', isPlayer: true, pcSlug: 'hero' })
    const oldEnemy = db.addCombatant(sessionId, { name: 'Old enemy', maxHp: 1, currentHp: 0, isPlayer: false })
    const [oldEnvironment] = await pullEncounterReference(db, vault, sessionId, 'environment', 'trail')
    const result = await startSceneCombat(db, vault, sessionId, 'ambush')
    expect(result.state).toMatchObject({ active: true, round: 1, environmentReferenceIds: [expect.any(Number)] })
    expect(result.state?.environmentReferenceIds).not.toContain(oldEnvironment.id)
    expect(result.combatants).toHaveLength(3)
    expect(result.combatants.find(item => item.id === pc.id)).toMatchObject({ currentHp: 4, currentStress: 2, armorSlotsUsed: 1, conditions: 'Poisoned' })
    expect(result.combatants.some(item => item.id === oldEnemy.id)).toBe(false)
    expect(result.combatants.filter(item => !item.isPlayer)).toEqual([
      expect.objectContaining({ name: adversary.name, currentHp: 6, currentStress: 0, thresholdMajor: 6, thresholdSevere: 10, evasion: 10, notes: expect.stringContaining(FEATURES) }),
      expect.objectContaining({ name: adversary.name, currentHp: 6, notes: expect.stringContaining('attackDamage: 2d10 + 3') }),
    ])
    expect(db.listSessionReferences(sessionId).filter(item => result.state?.environmentReferenceIds?.includes(item.id))).toEqual([
      expect.objectContaining({ referenceType: 'environment', sourceSceneSlug: 'ambush', details: (await vault.readEntity('environment', 'trail')).body }),
    ])
    expect(db.getCombatState(sessionId)).toEqual(result.state)
    expect(db.getTimelineEvents(sessionId)).toEqual([expect.objectContaining({ eventType: 'combat_started', sceneSlug: 'ambush' })])
  })

  it('requires confirmation before ending an active combat, then replaces it with fresh scene snapshots', async () => {
    await vault.writeEntity('scene', 'ambush', { name: 'Ambush', adversaries: [{ slug: 'raider', count: 2 }], environments: ['trail'] }, '')
    const first = await startSceneCombat(db, vault, sessionId, 'ambush')
    db.updateFearHope(sessionId, { round: 3, fear: 7 })
    const before = db.getCombatState(sessionId)
    await expect(startSceneCombat(db, vault, sessionId, 'ambush')).rejects.toMatchObject({ statusCode: 409 })
    expect(db.getCombatState(sessionId)).toEqual(before)
    expect(db.getCombatants(sessionId)).toEqual(first.combatants)
    await vault.writeEntity('scene', 'ambush', { adversaries: [{ slug: 'raider', count: 1 }] })
    await vault.writeEntity('adversary', 'raider', { maxHp: 9 })
    const second = await startSceneCombat(db, vault, sessionId, 'ambush', true)
    expect(second.state).toMatchObject({ active: true, round: 1, fear: 7 })
    expect(second.state?.environmentReferenceIds).not.toEqual(first.state?.environmentReferenceIds)
    expect(second.combatants).toEqual([expect.objectContaining({ maxHp: 9, currentHp: 9 })])
    expect(db.listSessionReferences(sessionId).filter(item => item.sourceSceneSlug === 'ambush')).toEqual([
      expect.objectContaining({ referenceType: 'adversary', maxHp: 9 }),
      expect.objectContaining({ referenceType: 'environment' }),
    ])
    expect(db.getTimelineEvents(sessionId).map(item => item.eventType)).toEqual(['combat_started', 'combat_ended', 'combat_started'])
    expect(db.getTimelineEvents(sessionId)[1].content).toBe('Combat ended')
  })

  it('does not end combat or remove enemies when a new scene encounter is missing or empty', async () => {
    db.startCombat(sessionId)
    const enemy = db.addCombatant(sessionId, { name: 'Still fighting', maxHp: 4, currentHp: 2, isPlayer: false })
    await vault.writeEntity('scene', 'empty', { name: 'Empty' }, '')
    await expect(startSceneCombat(db, vault, sessionId, 'missing', true)).rejects.toMatchObject({ statusCode: 404 })
    await expect(startSceneCombat(db, vault, sessionId, 'empty', true)).rejects.toMatchObject({ statusCode: 400 })
    expect(db.getCombatState(sessionId)?.active).toBe(true)
    expect(db.getCombatants(sessionId)).toEqual([enemy])
    expect(db.getTimelineEvents(sessionId)).toEqual([])
  })

  it('rolls back ending, enemy removal, snapshots, and timeline events if startup fails', async () => {
    await vault.writeEntity('scene', 'ambush', { name: 'Ambush', adversaries: [{ slug: 'raider', count: 2 }], environments: ['trail'] }, '')
    db.startCombat(sessionId)
    const enemy = db.addCombatant(sessionId, { name: 'Still fighting', maxHp: 4, currentHp: 2, isPlayer: false })
    const before = db.getCombatState(sessionId)
    const add = vi.spyOn(db, 'addCombatant').mockImplementationOnce(() => { throw new Error('Combatant insertion failed') })
    await expect(startSceneCombat(db, vault, sessionId, 'ambush', true)).rejects.toThrow('Combatant insertion failed')
    add.mockRestore()
    expect(db.getCombatState(sessionId)).toEqual(before)
    expect(db.getCombatants(sessionId)).toEqual([enemy])
    expect(db.listSessionReferences(sessionId)).toEqual([])
    expect(db.getTimelineEvents(sessionId)).toEqual([])
  })

  it('supports environment-only encounters and validates scene combat API inputs', async () => {
    await vault.writeEntity('scene', 'crossing', { name: 'Crossing', environments: ['trail'] }, '')
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', createError)
    let body: Record<string, unknown> = { sessionId, sceneSlug: 'crossing' }
    vi.stubGlobal('readBody', async () => body)
    const start = (await import('~/server/api/combat/index.post')).default
    const event = { context: { db, vault } }
    expect(await start(event as never)).toMatchObject({ state: { active: true, environmentReferenceIds: [expect.any(Number)] }, combatants: [] })
    for (const input of [{ sessionId: '1' }, { sessionId, sceneSlug: '' }, { sessionId, sceneSlug: 1 }, { sessionId, sceneSlug: 'crossing', endActiveCombat: 'true' }]) {
      body = input
      await expect(start(event as never)).rejects.toMatchObject({ statusCode: 400 })
    }
    body = { sessionId: 999, sceneSlug: 'crossing' }
    await expect(start(event as never)).rejects.toMatchObject({ statusCode: 404 })
    body = { sessionId, sceneSlug: 'crossing' }
    await expect(start(event as never)).rejects.toMatchObject({ statusCode: 409 })
  })

  it('validates and merges through generic vault POST/PUT/PATCH, with name or slug resolution', async () => {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', createError)
    let type = 'adversary'
    let slug = 'api-raider'
    vi.stubGlobal('getRouterParam', (_event: unknown, key: string) => key === 'type' ? type : slug)
    let body: Record<string, unknown> = { type, slug, data: { ...adversary }, content: FEATURES }
    vi.stubGlobal('readBody', async () => body)
    const event = { context: { db, vault } }
    const post = (await import('~/server/api/vault/entities.post')).default
    expect(await post(event as never)).toMatchObject({ entityType: 'adversary', slug: 'api-raider' })
    const original = await vault.readEntity(type, slug)
    const put = (await import('~/server/api/vault/[type]/[slug].put')).default
    const patch = (await import('~/server/api/vault/[type]/[slug].patch')).default
    body = { data: { name: 'API renamed', difficulty: 15, slug: 'cannot-change' } }
    expect(await put(event as never)).toMatchObject({
      slug, body: original.body, data: { name: 'API renamed', slug, difficulty: 15, customMetadata: adversary.customMetadata },
    })
    body = { data: { maxHp: 8 } }
    expect(await patch(event as never)).toMatchObject({ data: { name: 'API renamed', maxHp: 8 } })
    const resolve = (await import('~/server/api/vault/resolve/[slug].get')).default
    expect(await resolve(event as never)).toEqual({ entityType: 'adversary', slug })
    slug = 'API renamed'
    expect(await resolve(event as never)).toEqual({ entityType: 'adversary', slug: 'api-raider' })
    type = 'scene'
    slug = 'api-scene'
    body = { type, slug, data: { name: 'API Scene' }, content: FEATURES }
    await post(event as never)
    body = { data: { adversaries: [{ slug: 'api-raider', count: 3 }], environments: ['trail'] } }
    expect(await put(event as never)).toMatchObject({ body: original.body, data: { adversaries: [{ slug: 'api-raider', count: 3 }], environments: ['trail'] } })
    body = { data: { adversaries: [{ slug: 'missing', count: 1 }] } }
    await expect(put(event as never)).rejects.toMatchObject({ statusCode: 404 })
  })

  it.each(['adversary', 'environment'])('accepts %s through existing AI proposals and generic vault helper routes', async entityType => {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', createError)
    let id = ''
    vi.stubGlobal('getRouterParam', () => id)
    let query: Record<string, unknown> = {}
    vi.stubGlobal('getQuery', () => query)
    const slug = `ai-${entityType}`
    const data = entityType === 'adversary'
      ? { ...adversary, name: 'AI Raider' }
      : { ...environment, name: 'AI Trail' }
    const changes = [
      ...Object.entries(data).map(([field, value]) => ({ field, old: null, new: value })),
      { field: 'body', old: null, new: FEATURES },
    ]
    let body: Record<string, unknown> = { entityType, slug, changes, reasoning: 'Prepared encounter' }
    vi.stubGlobal('readBody', async () => body)
    const event = { context: { db, vault, campaign: { slug: 'isolated-test' } } }
    const createProposal = (await import('~/server/api/ai/proposals/index.post')).default
    const proposal = await createProposal(event as never)
    expect(proposal).toMatchObject({ entityType, slug, status: 'pending' })
    id = String(proposal.id)
    body = { decisions: changes.map(change => ({ field: change.field, decision: 'accepted' })) }
    const acceptProposal = (await import('~/server/api/ai/proposals/[id].put')).default
    expect(await acceptProposal(event as never)).toMatchObject({ entityType, slug, status: 'accepted' })
    expect(await vault.readEntity(entityType, slug)).toMatchObject({ data, body: expect.stringContaining('Retaliate — Reaction') })
    const list = (await import('~/server/api/vault/entities.get')).default
    expect(await list(event as never)).toEqual(expect.arrayContaining([expect.objectContaining({ slug, entityType })]))
    query = { type: entityType }
    const filtered = await list(event as never)
    expect(filtered.every(entity => entity.entityType === entityType)).toBe(true)
    query = { q: data.name }
    const search = (await import('~/server/api/vault/search.get')).default
    expect(await search(event as never)).toEqual(expect.arrayContaining([expect.objectContaining({ slug, entityType })]))
  })

  it('rejects an invalid stat block when the proposal is made, and syncs running sessions on accept', async () => {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', createError)
    let id = ''
    vi.stubGlobal('getRouterParam', () => id)
    let body: Record<string, unknown> = {}
    vi.stubGlobal('readBody', async () => body)
    const event = { context: { db, vault, campaign: { slug: 'isolated-test' } } }
    const createProposal = (await import('~/server/api/ai/proposals/index.post')).default
    const acceptProposal = (await import('~/server/api/ai/proposals/[id].put')).default
    body = { entityType: 'adversary', slug: 'raider', changes: [{ field: 'actions', old: null, new: [{ id: 'x', name: 'X', type: 'action', description: '', trigger: '', steps: [{ do: 'explode' }] }] }] }
    await expect(createProposal(event as never)).rejects.toMatchObject({ statusCode: 400 })
    body = { entityType: 'npc', slug: 'nobody', changes: [{ field: 'disposition', old: null, new: 'calm' }] }
    await expect(createProposal(event as never)).resolves.toMatchObject({ status: 'pending' }) // story fields are not stat blocks

    const [reference] = await pullEncounterReference(db, vault, sessionId, 'adversary', 'raider')
    const howl = { id: 'howl', name: 'Howl', type: 'action', fearCost: 1, description: 'A chilling howl.', trigger: '', steps: [{ do: 'note', text: 'Everyone hears it' }] }
    const changes = [{ field: 'actions', old: null, new: [howl] }]
    body = { entityType: 'adversary', slug: 'raider', changes }
    id = String((await createProposal(event as never)).id)
    body = { decisions: [{ field: 'actions', decision: 'accepted' }] }
    await acceptProposal(event as never)
    expect(db.listSessionReferences(sessionId).find(r => r.id === reference!.id)?.statBlock?.actions).toEqual([expect.objectContaining({ id: 'howl' })])
  })

  it('migrates existing reference rows without losing legacy details and survives database reopen', () => {
    const path = join(ROOT, 'legacy.db')
    const legacy = new BetterSqlite3(path)
    legacy.exec(`
      CREATE TABLE session_references (
        id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL, reference_type TEXT NOT NULL,
        label TEXT NOT NULL, details TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO session_references (id, session_id, reference_type, label, details) VALUES (1, 1, 'adversary', 'Legacy', 'Old notes');
      CREATE TABLE combat_state (
        session_id INTEGER PRIMARY KEY, round INTEGER NOT NULL DEFAULT 1,
        turn_index INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO combat_state (session_id, round, active) VALUES (1, 4, 0);
    `)
    legacy.close()
    const migrated = createDatabase(path)
    let environmentId: number
    try {
      expect(migrated.listSessionReferences(1)[0]).toMatchObject({ label: 'Legacy', details: 'Old notes', sourceEntitySlug: null, sourceSceneSlug: null, statBlock: null, maxHp: 0 })
      const session = migrated.createSession({ phase: 'prep' })
      expect(migrated.getCombatState(session.id)).toMatchObject({ round: 4, active: false })
      environmentId = migrated.createSessionReference(session.id, { referenceType: 'environment', label: 'Snapshot', sourceEntitySlug: 'trail', sourceSceneSlug: 'ambush', statBlock: { tier: 1, unknown: ['kept'] } }).id
      migrated.startCombat(session.id)
      migrated.setCombatEnvironmentReferences(session.id, [environmentId])
    } finally {
      migrated.close()
    }
    const reopened = createDatabase(path)
    try {
      expect(reopened.listSessionReferences(1).find(ref => ref.label === 'Snapshot')).toMatchObject({ sourceEntitySlug: 'trail', sourceSceneSlug: 'ambush', statBlock: { tier: 1, unknown: ['kept'] } })
      expect(reopened.getCombatState(1)).toMatchObject({ active: true, round: 1, environmentReferenceIds: [environmentId] })
      reopened.startCombat(1)
      expect(reopened.getCombatState(1)?.environmentReferenceIds).toBeUndefined()
    } finally {
      reopened.close()
    }
  })
})
