import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useSessionFlow } from '~/composables/useSessionFlow'
import { createDatabase, type Database } from '~/server/utils/db'

describe('scene board persistence', () => {
  let db: Database
  let sessionId: number
  let flow: ReturnType<typeof useSessionFlow>
  let api: {
    get: ReturnType<typeof vi.fn>
    post: ReturnType<typeof vi.fn>
    put: ReturnType<typeof vi.fn>
    del: ReturnType<typeof vi.fn>
  }

  beforeEach(async () => {
    db = createDatabase(':memory:')
    sessionId = db.createSession().id
    db.createFlowBlock(sessionId, { blockType: 'scene', sceneSlug: 'market', sortOrder: 0 })
    db.createFlowBlock(sessionId, { blockType: 'note', content: 'Remember the hidden letter.', sortOrder: 1 })
    db.createFlowBlock(sessionId, { blockType: 'scene', sceneSlug: 'ambush', sortOrder: 2 })
    db.createFlowBlock(sessionId, { blockType: 'scene', sceneSlug: 'camp', sortOrder: 3 })
    db.createFlowBlock(sessionId, { blockType: 'backup', sceneSlug: 'storm', sortOrder: 4 })
    api = {
      get: vi.fn(async () => db.getFlowBlocks(sessionId)),
      post: vi.fn(async (_url: string, body: Parameters<Database['createFlowBlock']>[1]) => db.createFlowBlock(sessionId, body)),
      put: vi.fn(async (url: string, body: Record<string, unknown>) => {
        if (url.endsWith('/reorder') && Array.isArray(body.orderedIds)) db.reorderFlowBlocks(sessionId, body.orderedIds)
        else db.updateFlowBlock(Number(url.split('/').at(-1)), body)
      }),
      del: vi.fn(async (url: string) => db.deleteFlowBlock(Number(url.split('/').at(-1)))),
    }
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('useApi', () => api)
    flow = useSessionFlow(sessionId)
    await flow.refresh()
  })

  afterEach(() => {
    db.close()
    vi.unstubAllGlobals()
  })

  function sceneOrder(type: 'scene' | 'backup') {
    return db.getFlowBlocks(sessionId).filter(b => b.blockType === type).map(b => b.sceneSlug)
  }

  function blockId(slug: string) {
    return flow.blocks.value.find(b => b.sceneSlug === slug)!.id
  }

  it('adds an unused scene to the end of Primary and persists it', async () => {
    await flow.moveScene('ruins', 'scene')
    expect(sceneOrder('scene')).toEqual(['market', 'ambush', 'camp', 'ruins'])
    expect(sceneOrder('backup')).toEqual(['storm'])
    expect(flow.blocks.value).toEqual(db.getFlowBlocks(sessionId))
    expect(db.getFlowBlocks(sessionId).map(b => b.sortOrder)).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('adds an unused scene directly to Backup', async () => {
    await flow.moveScene('ruins', 'backup')
    expect(sceneOrder('backup')).toEqual(['storm', 'ruins'])
    expect(api.post).toHaveBeenCalledWith(`/api/sessions/${sessionId}/flow`, {
      blockType: 'backup', sceneSlug: 'ruins', sortOrder: 5,
    })
  })

  it('inserts a new Primary scene before a specific card', async () => {
    await flow.moveScene('ruins', 'scene', blockId('ambush'))
    expect(sceneOrder('scene')).toEqual(['market', 'ruins', 'ambush', 'camp'])
  })

  it('moves a Primary scene to Backup without creating a duplicate', async () => {
    const id = blockId('ambush')
    await flow.moveScene('ambush', 'backup')
    expect(sceneOrder('scene')).toEqual(['market', 'camp'])
    expect(sceneOrder('backup')).toEqual(['storm', 'ambush'])
    expect(db.getFlowBlocks(sessionId).find(b => b.sceneSlug === 'ambush')?.id).toBe(id)
    expect(api.post).not.toHaveBeenCalled()
  })

  it('moves a Backup scene to Primary at a selected position', async () => {
    await flow.moveScene('storm', 'scene', blockId('market'))
    expect(sceneOrder('scene')).toEqual(['storm', 'market', 'ambush', 'camp'])
    expect(sceneOrder('backup')).toEqual([])
  })

  it('returns a selected scene to Unused by deleting only its flow block', async () => {
    await flow.moveScene('ambush', 'unused')
    expect(sceneOrder('scene')).toEqual(['market', 'camp'])
    expect(api.del).toHaveBeenCalledOnce()
    expect(api.post).not.toHaveBeenCalled()
    expect(flow.blocks.value).toEqual(db.getFlowBlocks(sessionId))
  })

  it('does not create a block when dropping an unused scene back in Unused', async () => {
    await flow.moveScene('ruins', 'unused')
    expect(api.del).not.toHaveBeenCalled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('reorders Primary scenes before a card and at the end', async () => {
    await flow.moveScene('camp', 'scene', blockId('market'))
    expect(sceneOrder('scene')).toEqual(['camp', 'market', 'ambush'])
    await flow.moveScene('camp', 'scene')
    expect(sceneOrder('scene')).toEqual(['market', 'ambush', 'camp'])
    expect(flow.blocks.value).toEqual(db.getFlowBlocks(sessionId))
  })

  it('reorders Backup scenes', async () => {
    await flow.moveScene('ruins', 'backup')
    await flow.moveScene('ruins', 'backup', blockId('storm'))
    expect(sceneOrder('backup')).toEqual(['ruins', 'storm'])
  })

  it('preserves existing notes and their content during moves and removals', async () => {
    const note = db.getFlowBlocks(sessionId).find(b => b.blockType === 'note')!
    await flow.moveScene('ambush', 'backup')
    await flow.moveScene('ruins', 'scene', blockId('camp'))
    await flow.moveScene('market', 'unused')
    const savedNote = db.getFlowBlocks(sessionId).find(b => b.id === note.id)
    expect(savedNote).toMatchObject({ content: note.content, blockType: 'note', sceneSlug: null })
  })

  it('supports empty destination columns and survives a reload', async () => {
    await flow.moveScene('storm', 'scene')
    await flow.moveScene('ruins', 'backup')
    const reloaded = useSessionFlow(sessionId)
    await reloaded.refresh()
    expect(reloaded.blocks.value).toEqual(flow.blocks.value)
    expect(sceneOrder('backup')).toEqual(['ruins'])
  })

  it('ignores a drop on the same card without server writes', async () => {
    await flow.moveScene('market', 'scene', blockId('market'))
    expect(api.put).not.toHaveBeenCalled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('rejects stale or wrong-column destinations before changing data', async () => {
    await expect(flow.moveScene('ruins', 'scene', 99999)).rejects.toThrow('destination scene')
    await expect(flow.moveScene('ruins', 'scene', blockId('storm'))).rejects.toThrow('destination scene')
    expect(api.put).not.toHaveBeenCalled()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('propagates failed writes instead of reporting a successful move', async () => {
    api.put.mockRejectedValueOnce(new Error('Database unavailable'))
    await expect(flow.moveScene('ambush', 'backup')).rejects.toThrow('Database unavailable')
    expect(sceneOrder('scene')).toEqual(['market', 'ambush', 'camp'])
    expect(sceneOrder('backup')).toEqual(['storm'])
  })
})
