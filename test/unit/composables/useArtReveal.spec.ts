import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useArtReveal } from '~/composables/useArtReveal'

const owner = { ownerType: 'adversary_token', ownerRef: 'drake' } as const
const shown = { url: '/api/table/images/a.png', label: 'Drake', ownerType: 'adversary_token', ownerRef: 'drake' }

describe('useArtReveal', () => {
  it('a failed show reports the error and still refreshes', async () => {
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('useApi', () => ({
      get: vi.fn(async () => { calls.push('GET'); return { reveal: null } }),
      post: vi.fn(async () => { calls.push('POST'); throw new Error('No art to show') }),
      del: vi.fn(),
    }))
    const calls: string[] = []
    const onError = vi.fn()
    await useArtReveal(7, onError).show(owner)
    expect(onError).toHaveBeenCalledWith('No art to show')
    expect(calls).toEqual(['POST', 'GET'])
    vi.unstubAllGlobals()
  })

  it('hide sends DELETE then refreshes the state', async () => {
    let reveal: typeof shown | null = shown
    const calls: string[] = []
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('useApi', () => ({
      get: vi.fn(async () => { calls.push('GET'); return { reveal } }),
      post: vi.fn(),
      del: vi.fn(async () => { calls.push('DELETE'); reveal = null }),
    }))
    const art = useArtReveal(7)
    await art.refresh()
    expect(art.reveal.value).toEqual(shown)
    await art.hide()
    expect(art.reveal.value).toBeNull()
    expect(calls).toEqual(['GET', 'DELETE', 'GET'])
    vi.unstubAllGlobals()
  })
})
