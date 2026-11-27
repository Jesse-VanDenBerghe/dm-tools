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
      useEntityTokens: () => ({ tokenFor: () => undefined }),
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
    expect(wrapper.get('.ui-art-meta').text()).toContain('Tier 2')
    await wrapper.get('.search-input').setValue('no match')
    expect(wrapper.text()).toContain('No stat blocks match your search.')
  })

  it('lists NPCs with a stat block among the stat blocks, linking to their own page', async () => {
    const raider = { slug: 'raider', data: { name: 'Raider', tier: 1, role: 'standard', difficulty: 10, maxHp: 5, maxStress: 3, thresholdMajor: 6, thresholdSevere: 10, attackModifier: 1, attackName: 'Seax', attackRange: 'melee', attackDamage: '1d8', attackDamageType: 'physical', motivesTactics: '', experiences: '' } }
    const { role, ...stats } = raider.data
    const reeve = { slug: 'reeve', data: { ...stats, name: 'Ari the Reeve', combatRole: role } }
    const baker = { slug: 'baker', data: { name: 'Baker' } }
    const get = vi.fn(async (url: string) => url.endsWith('type=npc') ? [reeve, baker] : [raider])
    const context = { ...bindings('adversary', { get }), useAsyncData: async (_key: string, fn: () => Promise<unknown>) => ({ data: shallowRef(await fn()) }) }
    await mountAsync(compileComponent('pages/world/[type]/index.vue', context))
    expect(wrapper.findAll('.roster-entry').map(row => [row.get('.ui-art-name').text(), row.attributes('href')])).toEqual([
      ['Ari the Reeve', '/world/npc/reeve'], ['Raider', '/world/adversary/raider'],
    ])
    expect(wrapper.text()).toContain('NPC · standard')
  })
})

describe('scene list archive', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  it('hides archived scenes until the Archived filter is on, and archives a scene', async () => {
    const scenes = [
      { slug: 'raid', data: { name: 'Raid', status: 'available' } },
      { slug: 'feast', data: { name: 'Feast', status: 'archived' } },
    ]
    const put = vi.fn(async () => ({}))
    const component = compileComponent('pages/world/[type]/index.vue', {
      useApi: () => ({ get: vi.fn(async () => null), put }),
      useCampaignRegistry: () => ({ request: { data: ref({ settings: {}, campaigns: [] }) } }),
      useTokenImages: () => ({ images: ref({}), refresh: vi.fn() }),
      artOwnerType,
      useRoute: () => ({ params: { type: 'scene' }, query: {} }),
      useEntityColor: () => computed(() => ({ color: 'red', bg: 'navy' })),
      useAsyncData: async () => ({ data: shallowRef(scenes) }),
    })
    wrapper = mount(defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(component) }) }), { global: { stubs } })
    await flushPromises()
    const names = () => wrapper.findAll('.ui-art-name').map(n => n.text())
    expect(names()).toEqual(['Raid'])

    await wrapper.findAll('.ui-pill').find(p => p.text() === 'Archived')!.trigger('click')
    expect(names()).toEqual(['Feast'])

    await wrapper.findAll('.ui-pill').find(p => p.text() === 'Any')!.trigger('click')
    await wrapper.get('[aria-label="Archive Raid"]').trigger('click')
    await flushPromises()
    expect(put).toHaveBeenCalledWith('/api/vault/scene/raid', { data: { status: 'archived' } })
    expect(names()).toEqual([])
  })
})

describe('location list grouping', () => {
  it('groups locations by parent, with the parent heading its own group', async () => {
    localStorage.setItem('dm-list-group-location', 'location')
    const locations = [
      { slug: 'hall', data: { name: 'The Hall', parent: '[[Ravnvik]]' } },
      { slug: 'howes', data: { name: 'The Howes', parent: '' } },
      { slug: 'ravnvik', data: { name: 'Ravnvik', parent: '' } },
      { slug: 'strand', data: { name: 'The Strand', parent: 'Ravnvik' } },
    ]
    const component = compileComponent('pages/world/[type]/index.vue', {
      useApi: () => ({ get: vi.fn(async () => null) }),
      useCampaignRegistry: () => ({ request: { data: ref({ settings: {}, campaigns: [] }) } }),
      useTokenImages: () => ({ images: ref({}), refresh: vi.fn() }),
      artOwnerType,
      useRoute: () => ({ params: { type: 'location' }, query: {} }),
      useEntityColor: () => computed(() => ({ color: 'red', bg: 'navy' })),
      useAsyncData: async () => ({ data: shallowRef(locations) }),
    })
    const wrapper = mount(defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(component) }) }), { global: { stubs } })
    await flushPromises()
    expect(wrapper.findAll('.roster-section').map(sec => [sec.find('.roster-heading').text().replace(/\s*\d+$/, ''), sec.findAll('.ui-art-name').map(n => n.text())])).toEqual([
      ['Ravnvik', ['Ravnvik', 'The Hall', 'The Strand']],
      ['No parent', ['The Howes']],
    ])
    wrapper.unmount()
    localStorage.removeItem('dm-list-group-location')
  })
})
