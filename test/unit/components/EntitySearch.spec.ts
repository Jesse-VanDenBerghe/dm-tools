// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const art = { url: '/api/table/images/wolf.png', crop: null }
const useEntityTokens = () => ({ tokenFor: (type?: string, slug?: string) => (type === 'adversary' && slug === 'wolf' ? art : undefined) })
const ArtStrip = defineComponent({ props: ['image', 'entityType'], setup: props => () => h('div', { class: 'ui-art-strip', 'data-image': props.image?.url ?? '' }) })
const wolf = { entityType: 'adversary', slug: 'wolf', data: { name: 'Wolf' } }

describe('EntitySearch step keys', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  async function create(stepKeys: boolean) {
    const search = compileComponent('components/EntitySearch.vue', { useApi: () => ({ get: async () => [wolf] }), useEntityTokens })
    wrapper = mount(search, { props: { stepKeys }, global: { components: { ArtStrip } } })
    await flushPromises()
    return wrapper.get('input')
  }

  it('emits step for the active row on left and right arrows', async () => {
    const input = await create(true)
    await input.trigger('keydown', { key: 'ArrowRight' })
    await input.trigger('keydown', { key: 'ArrowLeft' })
    expect(wrapper.emitted('step')).toEqual([[wolf, 1], [wolf, -1]])
    expect(wrapper.text()).toContain('←→ count')
  })

  it('leaves the arrows to the caret without step keys', async () => {
    const input = await create(false)
    await input.trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.emitted('step')).toBeUndefined()
  })

  it('shows each row\'s faded art by default', async () => {
    await create(false)
    expect(wrapper.get('.search-result .ui-art-strip').attributes('data-image')).toBe(art.url)
  })
})
