// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, reactive, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const StatBlock = defineComponent({ name: 'EncounterStatBlock', props: ['entityType', 'data'], setup: () => () => h('div', 'Prepared stats') })
const ScenePanel = defineComponent({ name: 'SceneEncounterPanel', props: ['sceneSlug', 'sceneData', 'editable'], emits: ['updated'], setup: () => () => h('div', 'Scene encounter') })

describe('encounter previews', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  async function createPreview(type: string, path: string) {
    const state = ref<{ isOpen: boolean; entityType: string | null; entitySlug: string | null }>({ isOpen: false, entityType: null, entitySlug: null })
    const close = vi.fn(() => { state.value = { isOpen: false, entityType: null, entitySlug: null } })
    const route = reactive({ path })
    const data = { name: 'Prepared entry', tier: 1, maxHp: 6, thresholdMajor: 4, thresholdSevere: 8 }
    wrapper = mount(compileComponent('components/SlideOver.vue', {
      useSlideOver: () => ({ state, close }),
      useApi: () => ({ get: vi.fn(async () => ({ data, body: 'A prepared feature.' })) }),
      useRoute: () => route,
      useWikilinks: () => ({ groupedEntities: ref([]), entityLinkColor: vi.fn(), openEntity: vi.fn() }),
      useEntityColor: () => computed(() => ({ color: 'red' })),
    }), {
      global: { stubs: { EncounterStatBlock: StatBlock, SceneEncounterPanel: ScenePanel, PcStatBlock: true, WikilinkBody: true, NuxtLink: true } },
    })
    state.value = { isOpen: true, entityType: type, entitySlug: 'entry' }
    await flushPromises()
    return { close, route, data }
  }

  it.each(['adversary', 'environment'])('shows %s stat blocks in the side panel without raw duplicate metadata', async (type) => {
    const { data, close } = await createPreview(type, '/world/adversary')
    expect(wrapper.findComponent(StatBlock).props('entityType')).toBe(type)
    expect(wrapper.findComponent(StatBlock).props('data')).toEqual(data)
    expect(wrapper.find('.metadata').exists()).toBe(false)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(close).toHaveBeenCalledOnce()
  })

  it('lets prep scene previews attach entries while run previews remain read-only', async () => {
    const { route } = await createPreview('scene', '/sessions/42/prep')
    expect(wrapper.findComponent(ScenePanel).props('editable')).toBe(true)
    wrapper.findComponent(ScenePanel).vm.$emit('updated', { name: 'Prepared entry', adversaries: [{ slug: 'raider', count: 2 }] })
    await flushPromises()
    expect(wrapper.findComponent(ScenePanel).props('sceneData').adversaries).toEqual([{ slug: 'raider', count: 2 }])
    route.path = '/sessions/42/run'
    await flushPromises()
    expect(wrapper.findComponent(ScenePanel).props('editable')).toBe(false)
  })
})
