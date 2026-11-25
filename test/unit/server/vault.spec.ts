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
  mkdirSync(join(TEST_VAULT, 'world', 'scenes'), { recursive: true })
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

  it('creates files named by entity name with slug in frontmatter', async () => {
    const data = { type: 'npc', name: 'Goblin King', tags: ['villain'], status: 'alive' }
    const body = '# Goblin King\n\nDescription here.'
    await vault.writeEntity('npc', 'goblin-king', data, body)

    const expectedPath = join(TEST_VAULT, 'world', 'npcs', 'Goblin King.md')
    expect(existsSync(expectedPath)).toBe(true)

    const content = readFileSync(expectedPath, 'utf-8')
    expect(content).toContain('slug: goblin-king')
    expect(content).toContain('name: Goblin King')
  })

  it('reads entity by slug via frontmatter lookup', async () => {
    const data = { type: 'npc', name: 'Goblin King', tags: ['villain'], status: 'alive' }
    const body = '# Goblin King\n\nDescription here.'
    await vault.writeEntity('npc', 'goblin-king', data, body)

    const entity = await vault.readEntity('npc', 'goblin-king')
    expect(entity.data.name).toBe('Goblin King')
    expect(entity.data.type).toBe('npc')
    expect(entity.slug).toBe('goblin-king')
    expect(entity.body).toContain('Description here.')
  })

  it('reads entity by name directly', async () => {
    const data = { type: 'npc', name: 'Goblin King', tags: ['villain'], status: 'alive' }
    const body = '# Goblin King\n\nDescription here.'
    await vault.writeEntity('npc', 'goblin-king', data, body)

    const entity = await vault.readEntityByName('npc', 'Goblin King')
    expect(entity.data.name).toBe('Goblin King')
    expect(entity.slug).toBe('goblin-king')
    expect(entity.body).toContain('Description here.')
  })

  it('lists entities by type', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King' }, '')
    await vault.writeEntity('npc', 'maren', { type: 'npc', name: 'Maren' }, '')

    const npcs = await vault.listEntities('npc')
    expect(npcs).toHaveLength(2)
    expect(npcs.map(e => e.data.name).sort()).toEqual(['Goblin King', 'Maren'])
    expect(npcs.map(e => e.slug).sort()).toEqual(['goblin-king', 'maren'])
  })

  it('updates an existing entity', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King', status: 'alive' }, 'Body.')
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King', status: 'dead' }, 'Updated body.')

    const entity = await vault.readEntity('npc', 'goblin-king')
    expect(entity.data.status).toBe('dead')
    expect(entity.body).toContain('Updated body.')

    // Should still be only one file
    const npcs = await vault.listEntities('npc')
    expect(npcs).toHaveLength(1)
  })

  it('renames file when entity name changes', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King', status: 'alive' }, 'Original.')
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Hobgoblin King', status: 'alive' }, 'Renamed.')

    const oldPath = join(TEST_VAULT, 'world', 'npcs', 'Goblin King.md')
    const newPath = join(TEST_VAULT, 'world', 'npcs', 'Hobgoblin King.md')
    expect(existsSync(oldPath)).toBe(false)
    expect(existsSync(newPath)).toBe(true)

    const entity = await vault.readEntity('npc', 'goblin-king')
    expect(entity.data.name).toBe('Hobgoblin King')
    expect(entity.body).toContain('Renamed.')
  })

  it('deletes an entity by slug', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King' }, '')
    await vault.deleteEntity('npc', 'goblin-king')

    const expectedPath = join(TEST_VAULT, 'world', 'npcs', 'Goblin King.md')
    expect(existsSync(expectedPath)).toBe(false)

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

  it('searches entity metadata and body content', async () => {
    await vault.writeEntity('npc', 'ash-captain', { name: 'Ash Captain', role: 'Moon Guard' }, 'Carries a moonwort seal.')
    await vault.writeEntity('location', 'blue-marsh', { name: 'Blue Marsh', region: 'Moon Coast' }, 'Reeds and still water.')

    expect((await vault.search('moonwort')).map(result => result.slug)).toEqual(['ash-captain'])
    expect((await vault.search('moon coast')).map(result => result.slug)).toEqual(['blue-marsh'])
  })

  it('attaches an image to an entity using name-based path', async () => {
    await vault.writeEntity('location', 'test-cave', { type: 'location', name: 'Test Cave', tags: [] }, 'A dark cave.')

    const sourceDir = join(TEST_VAULT, '_tmp')
    mkdirSync(sourceDir, { recursive: true })
    const sourcePath = join(sourceDir, 'upload.png')
    writeFileSync(sourcePath, Buffer.from('fake-png'))

    await vault.attachImage('location', 'test-cave', sourcePath, 'map.png')

    // Image should be stored under entity NAME directory, not slug
    const expectedImagePath = join(TEST_VAULT, 'world', 'locations', 'Test Cave', 'map.png')
    expect(existsSync(expectedImagePath)).toBe(true)
    expect(readFileSync(expectedImagePath).toString()).toBe('fake-png')

    const entity = await vault.readEntity('location', 'test-cave')
    expect(entity.data.image).toBe('map.png')
    expect(entity.body).toContain('![map.png](Test Cave/map.png)')
  })
})
