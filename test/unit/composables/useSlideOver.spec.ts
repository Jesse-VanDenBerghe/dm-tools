import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useSlideOver } from '~/composables/useSlideOver'

describe('useSlideOver tabs', () => {
  beforeEach(() => {
    const store = ref<unknown>()
    vi.stubGlobal('useState', (_k: string, init: () => unknown) => { store.value ??= init(); return store })
  })
  const active = (s: ReturnType<typeof useSlideOver>) => `${s.state.value.entityType}/${s.state.value.entitySlug}`
  const tabs = (s: ReturnType<typeof useSlideOver>) => s.state.value.tabs.map(t => t.entitySlug)

  it('adds a tab per new entity and switches to an already open one', () => {
    const s = useSlideOver()
    s.open('npc', 'ari'); s.open('location', 'ravnvik'); s.open('npc', 'ari')
    expect(tabs(s)).toEqual(['ari', 'ravnvik'])
    expect(active(s)).toBe('npc/ari')
  })

  it('closing the active tab moves to its neighbour; closing the last closes the panel', () => {
    const s = useSlideOver()
    s.open('npc', 'a'); s.open('npc', 'b'); s.open('npc', 'c')
    s.select(1)
    s.closeTab(1)
    expect(tabs(s)).toEqual(['a', 'c'])
    expect(active(s)).toBe('npc/c')
    s.closeTab(0)
    expect(active(s)).toBe('npc/c')
    s.closeTab(0)
    expect(s.state.value.isOpen).toBe(false)
    expect(tabs(s)).toEqual([])
  })

  it('keeps at most eight tabs, dropping the oldest', () => {
    const s = useSlideOver()
    for (let i = 0; i < 10; i++) s.open('npc', `n${i}`)
    expect(tabs(s)).toEqual(['n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9'])
  })
})

describe('useSlideOver minimize', () => {
  beforeEach(() => {
    const store = ref<unknown>()
    vi.stubGlobal('useState', (_k: string, init: () => unknown) => { store.value ??= init(); return store })
  })

  it('hides the panel but keeps its tabs until restored; close clears them', () => {
    const s = useSlideOver()
    s.open('npc', 'ari'); s.open('location', 'ravnvik')
    s.minimize()
    expect(s.state.value.isOpen).toBe(false)
    expect(s.state.value.tabs).toHaveLength(2)
    s.restore()
    expect(s.state.value).toMatchObject({ isOpen: true, entityType: 'location', entitySlug: 'ravnvik' })
    s.close()
    s.restore()
    expect(s.state.value.isOpen).toBe(false)
    expect(s.state.value.tabs).toEqual([])
  })
})
