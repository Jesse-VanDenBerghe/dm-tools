import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useCombat } from '~/composables/useCombat'

describe('prepared adversaries in combat', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('starts a scene encounter through one request and mirrors its combat state and enemies', async () => {
    const result = { state: { sessionId: 42, active: true, round: 1, environmentReferenceIds: [8] }, combatants: [{ id: 77, name: 'Raider' }] }
    const post = vi.fn(async () => result)
    vi.stubGlobal('ref', ref)
    const images = { 77: { url: '/api/table/images/r.png', crop: null } }
    const get = vi.fn(async () => ({ ...result, tokenImages: images }))
    vi.stubGlobal('useApi', () => ({ post, get }))
    const combat = useCombat(42)
    await combat.startCombat({ sceneSlug: 'ambush', endActiveCombat: true })
    expect(post).toHaveBeenCalledWith('/api/combat', { sessionId: 42, sceneSlug: 'ambush', endActiveCombat: true })
    expect(combat.state.value).toEqual(result.state)
    expect(combat.combatants.value).toEqual(result.combatants)
    expect(combat.tokenImages.value).toEqual(images) // refreshed after the start
  })

  it('asks the server to add the authoritative same-session snapshot', async () => {
    const post = vi.fn(async () => ({ id: 77, name: 'Raider', maxHp: 6, notes: 'Full prepared stat block and features.' }))
    vi.stubGlobal('ref', ref)
    const get = vi.fn(async () => ({ state: null, combatants: [{ id: 77, name: 'Raider', maxHp: 6, notes: 'Full prepared stat block and features.' }], tokenImages: {} }))
    vi.stubGlobal('useApi', () => ({ post, get }))
    const combat = useCombat(42)
    const result = await combat.addPrepared(12)
    expect(post).toHaveBeenCalledWith('/api/combat/combatants', { sessionId: 42, referenceId: 12 })
    expect(result.id).toBe(77)
    expect(combat.combatants.value).toEqual([result])
  })

  it('does not insert a local combatant when the prepared snapshot is rejected', async () => {
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('useApi', () => ({ post: vi.fn(async () => { throw new Error('Reference belongs to another session') }) }))
    const combat = useCombat(42)
    await expect(combat.addPrepared(12)).rejects.toThrow('another session')
    expect(combat.combatants.value).toEqual([])
  })
})
