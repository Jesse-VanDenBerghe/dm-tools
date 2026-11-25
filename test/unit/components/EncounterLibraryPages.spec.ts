// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, ref, shallowRef, Suspense } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'
import { artOwnerType } from '../../../utils/artOwner'

const Form = defineComponent({
  name: 'EncounterTemplateForm',
  props: ['entityType', 'initialData', 'initialBody', 'saving'],
  emits: ['submit', 'cancel'],
  setup: () => () => h('div', 'Stat block form'),
})
const StatBlock = defineComponent({
  name: 'EncounterStatBlock',
  props: ['entityType', 'data'],
  setup: () => () => h('div', 'Stat block'),
})
const Banner = defineComponent({ name: 'EntityBanner', props: ['entityType', 'slug', 'data'], setup: (_, { slots }) => () => h('div', slots.default?.()) })
const stubs = {
  EntityBanner: Banner,
  EncounterTemplateForm: Form, EncounterStatBlock: StatBlock, Teleport: true,
  PcStatBlock: true, WikilinkBody: true,
  NuxtLink: defineComponent({ props: ['to'], setup: (props, { slots }) => () => h('a', { href: props.to }, slots.default?.()) }),
}

describe('encounter library pages', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  function bindings(type: string, api: Record<string, unknown>, response?: unknown) {
    const push = vi.fn(async () => {})
    const data = shallowRef(response)
    const asyncData = Object.assign(Promise.resolve({
      data,
      error: ref(null),
      refresh: async () => { data.value = response },
    }), { data })
    return {
      useApi: () => api,
      useCampaignRegistry: () => ({ request: { data: ref({ settings: {}, campaigns: [] }) } }),
      useTokenImages: () => ({ images: ref({}), refresh: vi.fn() }),
      artOwnerType,
      useRoute: () => ({ params: { type, slug: 'raider' }, query: {} }),
      useRouter: () => ({ push }),
      useEntityColor: () => computed(() => ({ color: 'red', bg: 'navy' })),
      useAsyncData: () => asyncData,
      useWikilinks: () => ({ resolvedEntities: ref({}), groupedEntities: ref([]), entityLinkColor: vi.fn(), openEntity: vi.fn() }),
      push,
    }
  }

  async function mountAsync(component: ReturnType<typeof compileComponent>) {
    wrapper = mount(defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(component) }) }), { global: { stubs } })
    await flushPromises()
  }

  it.each(['adversary', 'environment'])('creates %s templates through the vault API with their full Markdown body', async (type) => {
    const post = vi.fn(async () => ({}))
    const context = bindings(type, { post })
    wrapper = mount(compileComponent('pages/world/[type]/new.vue', context), { global: { stubs } })
    const form = wrapper.findComponent(Form)
    expect(form.props('entityType')).toBe(type)
    form.vm.$emit('submit', { data: { name: 'Winter Raider', tier: 1, custom: 'preserved' }, body: '### Custom feature\nA prepared feature.' })
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/api/vault/entities', {
      type, slug: 'winter-raider',
      data: { name: 'Winter Raider', tier: 1, custom: 'preserved', slug: 'winter-raider' },
      content: '### Custom feature\nA prepared feature.',
    })
    expect(context.push).toHaveBeenCalledWith(`/world/${type}/winter-raider`)
  })

  it('keeps failed creates on the form instead of navigating away', async () => {
    const context = bindings('adversary', { post: vi.fn(async () => { throw new Error('Invalid damage expression') }) })
    wrapper = mount(compileComponent('pages/world/[type]/new.vue', context), { global: { stubs } })
    wrapper.findComponent(Form).vm.$emit('submit', { data: { name: 'Raider' }, body: 'Feature text' })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Invalid damage expression')
    expect(context.push).not.toHaveBeenCalled()
    expect(wrapper.findComponent(Form).props('saving')).toBe(false)
  })

  it('displays prepared stats and edits the existing vault entity without changing its slug', async () => {
    const entity = { data: { name: 'Raider', tier: 1, difficulty: 10, custom: 'preserved' }, body: 'A custom feature.', slug: 'raider' }
    const put = vi.fn(async () => ({}))
    await mountAsync(compileComponent('pages/world/[type]/[slug].vue', bindings('adversary', { put }, entity)))
    expect(wrapper.findComponent(StatBlock).props('data')).toEqual(entity.data)
    await wrapper.findAll('.btn-action').find(button => button.text() === 'Edit stat block')!.trigger('click')
    const form = wrapper.findComponent(Form)
    expect(form.props('initialData')).toEqual(entity.data)
    expect(form.props('initialBody')).toBe(entity.body)
    form.vm.$emit('submit', { data: { ...entity.data, name: 'Veteran Raider' }, body: 'Updated feature.' })
    await flushPromises()
    expect(put).toHaveBeenCalledWith('/api/vault/adversary/raider', {
      data: { ...entity.data, name: 'Veteran Raider' }, content: 'Updated feature.',
    })
    expect(wrapper.findComponent(Form).exists()).toBe(false)
  })

  it('searches reusable library entries by name and stat details', async () => {
    const entries = [
      { slug: 'raider', data: { name: 'Raider', tier: 1, role: 'standard', difficulty: 10 }, body: 'A custom feature.' },
      { slug: 'champion', data: { name: 'Champion', tier: 2, role: 'solo', difficulty: 15 }, body: 'Another feature.' },
    ]
    await mountAsync(compileComponent('pages/world/[type]/index.vue', bindings('adversary', {}, entries)))
    expect(wrapper.findAll('.roster-entry')).toHaveLength(2)
    await wrapper.get('.search-input').setValue('solo')
    expect(wrapper.findAll('.roster-entry')).toHaveLength(1)
    expect(wrapper.get('.roster-entry').text()).toContain('Champion')
    expect(wrapper.get('.art-meta').text()).toContain('Tier 2')
    await wrapper.get('.search-input').setValue('no match')
    expect(wrapper.text()).toContain('No adversaries match your search.')
  })
})
