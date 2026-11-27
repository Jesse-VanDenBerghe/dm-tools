// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, reactive, ref, shallowRef, Suspense, useId } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

describe('scene library attachment flow', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  async function createScene(type: 'adversary' | 'environment' = 'adversary') {
    let scene = { slug: 'ambush', body: '## Opening\nKeep the scene text.', data: { name: 'Ambush', hook: 'A winter ambush.' } as Record<string, unknown> }
    const entry = { entityType: type, slug: type === 'adversary' ? 'raider' : 'trail', data: { name: type === 'adversary' ? 'Raider' : 'Frozen trail' }, body: 'Prepared features.' }
    const api = {
      get: vi.fn(async (url: string) => {
        if (url === '/api/vault/entities') return [entry]
        if (url === `/api/vault/${entry.entityType}/${entry.slug}`) return entry
        throw new Error(`Unexpected GET: ${url}`)
      }),
      put: vi.fn(async (_url: string, body: { data: Record<string, unknown> }) => {
        scene = { ...scene, data: { ...scene.data, ...body.data } }
        return scene
      }),
    }
    const entity = shallowRef(scene)
    const bindings = {
      reactive, useId,
      useApi: () => api,
      useSlideOver: () => ({ open: vi.fn() }),
      useRoute: () => ({ params: { slug: 'ambush' } }),
      useRouter: () => ({ push: vi.fn() }),
      useEntityColor: () => computed(() => ({ color: 'red' })),
      useAsyncData: () => Promise.resolve({ data: entity }),
      useWikilinks: () => ({ groupedEntities: ref([]), entityLinkColor: vi.fn(), openEntity: vi.fn(), resolvedEntities: ref({}) }),
      useEntityTokens: () => ({ tokenFor: () => undefined }),
      useBeats: () => ({ beats: ref([]), beatOutcomes: ref({}), sceneOutcomes: ref([]), refresh: vi.fn() }),
    }
    const page = compileComponent('pages/world/scene/[slug].vue', bindings)
    const panel = compileComponent('components/SceneEncounterPanel.vue', bindings)
    const search = compileComponent('components/EntitySearch.vue', bindings)
    wrapper = mount(defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(page) }) }), {
      global: {
        components: { SceneEncounterPanel: panel, EntitySearch: search },
        stubs: { Teleport: true, NuxtLink: true, WikilinkBody: true },
      },
    })
    await flushPromises()
    await wrapper.get('.scene-encounter header button').trigger('click')
    await flushPromises()
    return { api, entity, getSavedScene: () => scene }
  }

  it('immediately displays clicked attachments and updates counts and removal without a reload', async () => {
    const { api, entity, getSavedScene } = await createScene()
    await wrapper.get('.search-result').trigger('click')
    await flushPromises()
    expect(api.put).toHaveBeenCalledWith('/api/vault/scene/ambush', { data: { adversaries: [{ slug: 'raider', count: 1 }], environments: [] } })
    expect(wrapper.get('.attached-row').text()).toContain('Raider')
    expect(entity.value.data.adversaries).toEqual([{ slug: 'raider', count: 1 }])
    await wrapper.get('.attached-row input').setValue('3')
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('.attached-row input').element.value).toBe('3')
    expect(getSavedScene().data.adversaries).toEqual([{ slug: 'raider', count: 3 }])
    await wrapper.get('button[aria-label="Detach raider"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.attached-row').exists()).toBe(false)
    expect(getSavedScene().body).toBe('## Opening\nKeep the scene text.')
    expect(getSavedScene().data.hook).toBe('A winter ambush.')
  })

  it('immediately displays an environment attached using the real picker keyboard controls', async () => {
    const { getSavedScene } = await createScene('environment')
    await wrapper.get('.entity-search input').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(wrapper.get('.attached-row').text()).toContain('Frozen trail')
    expect(getSavedScene().data.environments).toEqual(['trail'])
    expect(wrapper.find('.library-picker').exists()).toBe(false)
  })
})
