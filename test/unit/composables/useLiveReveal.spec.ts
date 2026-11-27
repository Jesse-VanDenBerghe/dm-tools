import { describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { useLiveReveal } from '~/composables/useLiveReveal'
import { useArtReveal } from '~/composables/useArtReveal'

describe('useLiveReveal', () => {
  it('shows art on the running session and is not live without one', async () => {
    let running: { id: number } | null = { id: 9 }
    const post = vi.fn(async () => ({}))
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('computed', computed)
    vi.stubGlobal('useState', (_k: string, init: () => unknown) => ref(init()))
    vi.stubGlobal('useArtReveal', useArtReveal)
    vi.stubGlobal('useApi', () => ({
      get: vi.fn(async (path: string) => (path === '/api/sessions/running' ? running : { reveal: null })),
      post,
      del: vi.fn(),
    }))
    const live = useLiveReveal()
    await live.sync()
    expect(live.live.value).toBe(true)
    await live.show({ ownerType: 'npc_token', ownerRef: 'thorbjorg' })
    expect(post).toHaveBeenCalledWith('/api/table/9/reveal', { ownerType: 'npc_token', ownerRef: 'thorbjorg' })
    running = null
    await live.sync()
    expect(live.live.value).toBe(false)
    await live.show({ ownerType: 'npc_token', ownerRef: 'thorbjorg' })
    expect(post).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
})
