import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { VaultService } from '~/server/utils/vault'

const TEST_VAULT = join(__dirname, '__test-vault__')

function createVault() {
  mkdirSync(join(TEST_VAULT, 'world', 'npcs'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'world', 'locations'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'world', 'factions'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'world', 'items'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'world', 'lore'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'sessions'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'templates'), { recursive: true })
  mkdirSync(join(TEST_VAULT, '_config'), { recursive: true })
}

describe('VaultService', () => {
  let vault: VaultService

  beforeEach(() => {
    createVault()
    vault = new VaultService(TEST_VAULT)
  })

  afterEach(() => {
    rmSync(TEST_VAULT, { recursive: true, force: true })
  })

  it('creates and reads an entity', async () => {
    const data = { type: 'npc', name: 'Goblin King', tags: ['villain'], status: 'alive' }
    const body = '# Goblin King\n\nDescription here.'
    await vault.writeEntity('npc', 'goblin-king', data, body)

    const entity = await vault.readEntity('npc', 'goblin-king')
    expect(entity.data.name).toBe('Goblin King')
    expect(entity.data.type).toBe('npc')
    expect(entity.body).toContain('Description here.')
  })

  it('lists entities by type', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King' }, '')
    await vault.writeEntity('npc', 'maren', { type: 'npc', name: 'Maren' }, '')

    const npcs = await vault.listEntities('npc')
    expect(npcs).toHaveLength(2)
    expect(npcs.map(e => e.data.name).sort()).toEqual(['Goblin King', 'Maren'])
  })

  it('updates an existing entity', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King', status: 'alive' }, 'Body.')
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King', status: 'dead' }, 'Updated body.')

    const entity = await vault.readEntity('npc', 'goblin-king')
    expect(entity.data.status).toBe('dead')
    expect(entity.body).toContain('Updated body.')
  })

  it('deletes an entity', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King' }, '')
    await vault.deleteEntity('npc', 'goblin-king')

    await expect(vault.readEntity('npc', 'goblin-king')).rejects.toThrow()
  })

  it('searches entities by name', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King' }, '')
    await vault.writeEntity('npc', 'maren', { type: 'npc', name: 'Maren' }, '')
    await vault.writeEntity('location', 'thornfield', { type: 'location', name: 'Thornfield Village' }, '')

    const results = await vault.search('goblin')
    expect(results).toHaveLength(1)
    expect(results[0].data.name).toBe('Goblin King')
  })

  it('searches across all types', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King', tags: ['boss'] }, '')
    await vault.writeEntity('location', 'goblin-cave', { type: 'location', name: 'Goblin Cave' }, '')

    const results = await vault.search('goblin')
    expect(results).toHaveLength(2)
  })

  it('resolves entity path for each type', () => {
    expect(vault.entityPath('npc', 'goblin-king')).toBe(join(TEST_VAULT, 'world', 'npcs', 'goblin-king.md'))
    expect(vault.entityPath('location', 'thornfield')).toBe(join(TEST_VAULT, 'world', 'locations', 'thornfield.md'))
    expect(vault.entityPath('session', 'session-001')).toBe(join(TEST_VAULT, 'sessions', 'session-001.md'))
  })

  it('attaches an image to an entity', async () => {
    await vault.writeEntity('location', 'test-cave', { type: 'location', name: 'Test Cave', tags: [] }, 'A dark cave.')

    const sourceDir = join(TEST_VAULT, '_tmp')
    mkdirSync(sourceDir, { recursive: true })
    const sourcePath = join(sourceDir, 'upload.png')
    writeFileSync(sourcePath, Buffer.from('fake-png'))

    await vault.attachImage('location', 'test-cave', sourcePath, 'map.png')

    const expectedImagePath = join(TEST_VAULT, 'world', 'locations', 'test-cave', 'map.png')
    expect(existsSync(expectedImagePath)).toBe(true)
    expect(readFileSync(expectedImagePath).toString()).toBe('fake-png')

    const entity = await vault.readEntity('location', 'test-cave')
    expect(entity.data.image).toBe('map.png')
  })
})
