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
    const state = ref<{ isOpen: boolean; entityType: string | null; entitySlug: string | null; tabs: Array<{ entityType: string; entitySlug: string }> }>({ isOpen: false, entityType: null, entitySlug: null, tabs: [] })
    const close = vi.fn(() => { state.value = { isOpen: false, entityType: null, entitySlug: null, tabs: [] } })
    const minimize = vi.fn(() => { state.value = { ...state.value, isOpen: false } })
    const route = reactive({ path })
    const data = { name: 'Prepared entry', tier: 1, maxHp: 6, thresholdMajor: 4, thresholdSevere: 8 }
    wrapper = mount(compileComponent('components/SlideOver.vue', {
      useSlideOver: () => ({ state, close, minimize, select: vi.fn(), closeTab: vi.fn(), setTabName: vi.fn() }),
      useApi: () => ({ get: vi.fn(async () => ({ data, body: 'A prepared feature.' })) }),
      useRoute: () => route,
      useWikilinks: () => ({ groupedEntities: ref([]), entityLinkColor: vi.fn(), openEntity: vi.fn() }),
      useEntityColor: () => computed(() => ({ color: 'red' })),
    }), {
      global: { stubs: { EncounterStatBlock: StatBlock, SceneEncounterPanel: ScenePanel, PcStatBlock: true, WikilinkBody: true, NuxtLink: true } },
    })
    state.value = { isOpen: true, entityType: type, entitySlug: 'entry', tabs: [{ entityType: type, entitySlug: 'entry' }] }
    await flushPromises()
    return { state, close, minimize, route, data }
  }

  it.each(['adversary', 'environment'])('shows %s stat blocks in the side panel without raw duplicate metadata', async (type) => {
    const { data, close, minimize } = await createPreview(type, '/world/adversary')
    expect(wrapper.findComponent(StatBlock).props('entityType')).toBe(type)
    expect(wrapper.findComponent(StatBlock).props('data')).toEqual(data)
    expect(wrapper.find('.metadata').exists()).toBe(false)
    // Esc minimizes (tabs kept), it does not close
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(minimize).toHaveBeenCalledOnce()
    expect(close).not.toHaveBeenCalled()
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
  it('asks before closing several tabs; one tab closes straight away', async () => {
    const { state, close, minimize } = await createPreview('adversary', '/world/adversary')
    const closeAll = () => wrapper.get('[aria-label="Close all tabs"]').trigger('click')
    const dialog = () => document.body.querySelector<HTMLElement>('[role="alertdialog"]')
    state.value = { ...state.value, tabs: [...state.value.tabs, { entityType: 'npc', entitySlug: 'ari' }] }
    await closeAll()
    expect(dialog()?.textContent).toContain('Close all 2 tabs?')
    expect(close).not.toHaveBeenCalled()
    // Esc cancels the question, not the panel
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await flushPromises()
    expect(dialog()).toBeNull()
    expect(minimize).not.toHaveBeenCalled()
    await closeAll()
    dialog()!.querySelector<HTMLButtonElement>('.ui-btn-outline')!.click()
    expect(close).toHaveBeenCalledOnce()
  })
})
