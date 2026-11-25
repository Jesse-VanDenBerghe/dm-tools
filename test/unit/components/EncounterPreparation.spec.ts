// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'
import { readSceneEncounterLinks } from '~/utils/encounter'

const EntitySearch = defineComponent({
  name: 'EntitySearch',
  props: ['entityTypes', 'excludedStatuses'],
  emits: ['select', 'close'],
  setup: () => () => h('div', 'Library search'),
})

describe('scene encounter attachments', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  async function createPanel(sceneData: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
    const api = {
      get: vi.fn(async (url: string) => ({ data: { name: url.includes('/adversary/') ? 'Raider' : 'Frozen trail' } })),
      put: vi.fn(async (_url: string, body: { data: Record<string, unknown> }) => ({ data: { ...sceneData, ...body.data } })),
      post: vi.fn(async () => ({ references: [] })),
    }
    const open = vi.fn()
    const component = compileComponent('components/SceneEncounterPanel.vue', { useApi: () => api, useSlideOver: () => ({ open }) })
    wrapper = mount(component, {
      props: { sceneSlug: 'ambush', sceneData, editable: true, ...extra },
      global: { stubs: { EntitySearch } },
    })
    await flushPromises()
    return { api, open }
  }

  const raider = { entityType: 'adversary', slug: 'raider', data: { name: 'Raider' }, body: 'A custom feature.' }
  const trail = { entityType: 'environment', slug: 'trail', data: { name: 'Frozen trail' }, body: 'A traversal feature.' }

  it('attaches an adversary without replacing scene text or unrelated metadata', async () => {
    const { api } = await createPanel({ hook: 'A winter ambush.' })
    await wrapper.get('header button').trigger('click')
    wrapper.findComponent(EntitySearch).vm.$emit('select', raider)
    await flushPromises()
    expect(api.put).toHaveBeenCalledWith('/api/vault/scene/ambush', {
      data: { adversaries: [{ slug: 'raider', count: 1 }], environments: [] },
    })
    expect(wrapper.emitted('updated')?.[0]?.[0]).toEqual({
      hook: 'A winter ambush.', adversaries: [{ slug: 'raider', count: 1 }], environments: [],
    })
  })

  it('attaches environments and avoids duplicate environment links', async () => {
    const { api } = await createPanel({ adversaries: [], environments: ['trail'] })
    await wrapper.get('header button').trigger('click')
    wrapper.findComponent(EntitySearch).vm.$emit('select', trail)
    await flushPromises()
    expect(api.put).toHaveBeenCalledWith('/api/vault/scene/ambush', { data: { adversaries: [], environments: ['trail'] } })
  })

  it('increments existing adversary counts when attaching another copy', async () => {
    const { api } = await createPanel({ adversaries: [{ slug: 'raider', count: 2 }] })
    await wrapper.get('header button').trigger('click')
    wrapper.findComponent(EntitySearch).vm.$emit('select', raider)
    await flushPromises()
    expect(api.put).toHaveBeenCalledWith('/api/vault/scene/ambush', {
      data: { adversaries: [{ slug: 'raider', count: 3 }], environments: [] },
    })
  })

  it('rejects invalid counts explicitly without a server write', async () => {
    const { api } = await createPanel({ adversaries: [{ slug: 'raider', count: 2 }] })
    await wrapper.get('input[type="number"]').setValue('0')
    await flushPromises()
    expect(api.put).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('count from 1 to 100')
  })

  it('does not exceed the supported count when adding another copy', async () => {
    const { api } = await createPanel({ adversaries: [{ slug: 'raider', count: 100 }] })
    await wrapper.get('header button').trigger('click')
    wrapper.findComponent(EntitySearch).vm.$emit('select', raider)
    await flushPromises()
    expect(api.put).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('count from 1 to 100')
  })

  it('detaches an entry without deleting its vault template', async () => {
    const { api } = await createPanel({ adversaries: [{ slug: 'raider', count: 2 }], environments: ['trail'] })
    await wrapper.get('button[aria-label="Detach raider"]').trigger('click')
    await flushPromises()
    expect(api.put).toHaveBeenCalledWith('/api/vault/scene/ambush', { data: { adversaries: [], environments: ['trail'] } })
    expect(api.post).not.toHaveBeenCalled()
  })

  it('previews attached templates and requests combat for the selected scene', async () => {
    const { api, open } = await createPanel({ adversaries: [{ slug: 'raider', count: 2 }], environments: ['trail'] }, { editable: false, sessionId: 42 })
    await wrapper.get('.reference-name').trigger('click')
    expect(open).toHaveBeenCalledWith('adversary', 'raider')
    expect(wrapper.find('input[type="number"]').exists()).toBe(false)
    expect(wrapper.get('.start-combat-btn').text()).toBe('Start combat')
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    expect(api.post).not.toHaveBeenCalled()
    expect(wrapper.emitted('startCombat')).toEqual([['ambush']])
    await wrapper.setProps({ combatStarting: true })
    expect(wrapper.get('.start-combat-btn').text()).toBe('Starting combat...')
    expect(wrapper.get('.start-combat-btn').attributes('disabled')).toBeDefined()
  })

  it('shows malformed vault attachments rather than silently ignoring them', async () => {
    await createPanel({ adversaries: 'not a list' })
    expect(wrapper.get('[role="alert"]').text()).toContain('must be lists')
    expect(wrapper.get('header button').attributes('disabled')).toBeDefined()
    expect(() => readSceneEncounterLinks({ environments: [null] })).toThrow('nonempty slug')
  })

  it('keeps failures visible and does not emit a successful update', async () => {
    const { api } = await createPanel()
    api.put.mockRejectedValueOnce(new Error('Vault is read-only'))
    await wrapper.get('header button').trigger('click')
    wrapper.findComponent(EntitySearch).vm.$emit('select', raider)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Vault is read-only')
    expect(wrapper.emitted('updated')).toBeUndefined()
    expect(wrapper.findComponent(EntitySearch).exists()).toBe(true)
  })
})

describe('encounter roster pulls', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  async function createRoster() {
    const state = ref({ references: [] })
    const act = vi.fn(async () => ({ references: [] }))
    const refresh = vi.fn(async () => {})
    const component = compileComponent('components/PrepEncounterPanel.vue', {
      useDaggerheartAssist: () => ({ state, act, refresh, createReference: vi.fn(), deleteReference: vi.fn() }),
    })
    wrapper = mount(component, {
      props: { sessionId: 42, sceneSlugs: ['ambush'], sceneNames: { ambush: 'Winter ambush' } },
      global: { stubs: { EntitySearch, EncounterReferenceList: true, AdversaryForm: true } },
    })
    await flushPromises()
    return { act, state }
  }

  it('pulls the requested number of independent adversary copies', async () => {
    const { act } = await createRoster()
    await wrapper.get('.library-btn').trigger('click')
    await wrapper.get('input[type="number"]').setValue('3')
    wrapper.findComponent(EntitySearch).vm.$emit('select', { entityType: 'adversary', slug: 'raider' })
    await flushPromises()
    expect(act).toHaveBeenCalledWith('reference-pull', { entityType: 'adversary', entitySlug: 'raider', count: 3 })
    expect(wrapper.emitted('changed')).toHaveLength(1)
  })

  it('pulls environments once regardless of the adversary copy count', async () => {
    const { act } = await createRoster()
    await wrapper.get('.library-btn').trigger('click')
    await wrapper.get('input[type="number"]').setValue('3')
    wrapper.findComponent(EntitySearch).vm.$emit('select', { entityType: 'environment', slug: 'trail' })
    await flushPromises()
    expect(act).toHaveBeenCalledWith('reference-pull', { entityType: 'environment', entitySlug: 'trail', count: 1 })
  })

  it('pulls a prepared scene and explains when it has no encounter attachments', async () => {
    const { act } = await createRoster()
    await wrapper.get('.scene-pulls button').trigger('click')
    await flushPromises()
    expect(act).toHaveBeenCalledWith('scene-references-pull', { sceneSlug: 'ambush' })
    expect(wrapper.get('[role="status"]').text()).toContain('no attached adversaries or environments')
  })

  it('keeps failed pulls visible without reporting success', async () => {
    const { act } = await createRoster()
    act.mockRejectedValueOnce(new Error('Template not found'))
    await wrapper.get('.library-btn').trigger('click')
    wrapper.findComponent(EntitySearch).vm.$emit('select', { entityType: 'adversary', slug: 'missing' })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Template not found')
    expect(wrapper.emitted('changed')).toBeUndefined()
  })
})
