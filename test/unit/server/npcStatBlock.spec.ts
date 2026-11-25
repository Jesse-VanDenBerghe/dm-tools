import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import BetterSqlite3 from 'better-sqlite3'
import { createDatabase, type Database } from '~/server/utils/db'
import { VaultService } from '~/server/utils/vault'
import { addReferenceCombatant } from '~/server/utils/combatRoster'
import { pullSceneReferences } from '~/server/utils/encounterRoster'
import { tokenImage } from '~/server/utils/tableTokens'
import { npcStatBlock, readSceneEncounterLinks } from '~/utils/encounter'
import { revealOwner } from '~/utils/revealOwner'

const ROOT = join(__dirname, '__npc-stat-block-test__')
const npc = {
  name: 'Kolbeinn', role: 'jarl', location: 'Hall', disposition: 'hostile',
  combatRole: 'solo', tier: 2, difficulty: 14, maxHp: 9, maxStress: 4, thresholdMajor: 7, thresholdSevere: 14,
  attackModifier: 1, attackName: 'Axe', attackRange: 'melee', attackDamage: '2d8 + 2', attackDamageType: 'physical',
  motivesTactics: 'Crush', experiences: 'War +2',
}

describe('npcStatBlock', () => {
  const data = { ...npc, slug: 'kolbeinn' }
  it('maps combatRole to role and keeps the NPC story role out', () => {
    const block = npcStatBlock(data)!
    expect(block).toMatchObject({ role: 'solo', maxHp: 9, name: 'Kolbeinn', attackFearCost: 1 })
    expect(block.combatRole).toBeUndefined()
    for (const key of ['status', 'disposition', 'location']) expect(block).not.toHaveProperty(key)
    expect(npcStatBlock({ ...data, status: 'alive', tags: ['x'], type: 'npc' })).not.toHaveProperty('status')
  })
  it('is null without a valid stat block', () => {
    expect(npcStatBlock({ name: 'Bob', slug: 'bob', role: 'smith' })).toBeNull()
    expect(npcStatBlock({ ...data, maxHp: -1 })).toBeNull()
    expect(npcStatBlock({ ...data, combatRole: undefined })).toBeNull()
    expect(npcStatBlock({ ...data, combatRole: 'jarl' })).toBeNull()
  })
})

describe('scene links with type', () => {
  it('keeps type npc and treats absent as adversary', () => {
    expect(readSceneEncounterLinks({ adversaries: [{ slug: 'a', count: 1 }, { slug: 'k', count: 2, type: 'npc' }] }).adversaries)
      .toEqual([{ slug: 'a', count: 1 }, { slug: 'k', count: 2, type: 'npc' }])
    expect(() => readSceneEncounterLinks({ adversaries: [{ slug: 'a', count: 1, type: 'pc' }] })).toThrow('npc')
  })
})

describe('NPC as scene adversary', () => {
  let vault: VaultService
  let db: Database
  let sessionId: number
  beforeEach(async () => {
    mkdirSync(ROOT, { recursive: true })
    vault = new VaultService(join(ROOT, 'vault'))
    db = createDatabase(':memory:')
    sessionId = db.createSession({ phase: 'run' }).id
    db.ensureCombatState(sessionId)
    db.startCombat(sessionId)
    await vault.writeEntity('npc', 'kolbeinn', { ...npc }, 'Story.')
    await vault.writeEntity('npc', 'bob', { name: 'Bob', role: 'smith' }, '')
  })
  afterEach(() => { db.close(); rmSync(ROOT, { recursive: true, force: true }) })

  it('rejects an invalid NPC stat block on write and an NPC without one on a scene', async () => {
    await expect(vault.writeEntity('npc', 'bad', { name: 'Bad', combatRole: 'solo', maxHp: 'x' }, '')).rejects.toMatchObject({ statusCode: 400 })
    await expect(vault.writeEntity('scene', 's', { name: 'S', adversaries: [{ slug: 'bob', count: 1, type: 'npc' }] }, '')).rejects.toMatchObject({ statusCode: 400 })
    await expect(vault.writeEntity('scene', 's', { name: 'S', adversaries: [{ slug: 'kolbeinn', count: 1 }] }, '')).rejects.toMatchObject({ statusCode: 404 })
  })

  it('snapshots the NPC, builds a combatant and shows npc_token art', async () => {
    await vault.writeEntity('scene', 'hall', { name: 'Hall', adversaries: [{ slug: 'kolbeinn', count: 1, type: 'npc' }] }, '')
    const [ref] = await pullSceneReferences(db, vault, sessionId, 'hall')
    expect(ref).toMatchObject({ sourceEntitySlug: 'kolbeinn', sourceType: 'npc', maxHp: 9, label: 'Kolbeinn', statBlock: { role: 'solo' } })
    const c = addReferenceCombatant(db, sessionId, ref!.id)
    expect(c).toMatchObject({ sourceSlug: 'kolbeinn', sourceType: 'npc' })
    db.setTableImage('npc_token', 'kolbeinn', 'k.png')
    db.setTableImage('adversary_token', 'kolbeinn', 'a.png')
    expect(tokenImage(db, c)?.url).toBe('/api/table/images/k.png')
    expect(revealOwner(c)).toEqual({ ownerType: 'npc_token', ownerRef: 'kolbeinn' })
  })

  it('keeps the NPC body and story fields when only the stat block is patched', async () => {
    await vault.writeEntity('npc', 'kolbeinn', { maxHp: 12 }, undefined)
    const read = await vault.readEntity('npc', 'kolbeinn')
    expect(read.body.trim()).toBe('Story.')
    expect(read).toMatchObject({ data: { role: 'jarl', location: 'Hall', maxHp: 12 } })
  })

  it('lets a story-only write through an invalid stored block, and does not use the story body as details', async () => {
    await vault.writeEntity('npc', 'kolbeinn', { ...npc, maxHp: -5 }, 'Story.').catch(() => {})
    await vault.writeEntity('npc', 'kolbeinn', { ...npc }, 'Story.')
    await vault.writeEntity('scene', 'hall', { name: 'Hall', adversaries: [{ slug: 'kolbeinn', count: 1, type: 'npc' }] }, '')
    const [ref] = await pullSceneReferences(db, vault, sessionId, 'hall')
    expect(ref?.details).toBe('')
    const path = join(ROOT, 'vault', 'world', 'npcs', 'Kolbeinn.md')
    const { readFileSync, writeFileSync } = await import('node:fs')
    writeFileSync(path, readFileSync(path, 'utf-8').replace('maxHp: 9', 'maxHp: -5'))
    await expect(vault.writeEntity('npc', 'kolbeinn', { disposition: 'friendly' }, undefined)).resolves.toBeUndefined()
    await expect(vault.writeEntity('npc', 'kolbeinn', { tier: 2 }, undefined)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('reads old rows without source_type as adversary', () => {
    const path = join(ROOT, 'old.db')
    const old = createDatabase(path)
    const s = old.createSession({ phase: 'run' })
    const sqlite = new BetterSqlite3(path)
    sqlite.prepare("INSERT INTO session_references (session_id, reference_type, label, source_entity_slug) VALUES (?, 'adversary', 'Old', 'x')").run(s.id)
    sqlite.close()
    expect(old.listSessionReferences(s.id)[0]?.sourceType).toBe('adversary')
    expect(old.addCombatant(s.id, { name: 'C', maxHp: 1, currentHp: 1, isPlayer: false, sourceSlug: 'x' }).sourceType).toBe('adversary')
    old.close()
  })
})
