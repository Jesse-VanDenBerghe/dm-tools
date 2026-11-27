// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const NuxtLink = defineComponent({ props: ['to'], setup: (props, { slots }) => () => h('a', { href: props.to }, slots.default?.()) })

describe('RecapScenesStep', () => {
  it('lists the scenes the timeline logged, in play order, and archives one', async () => {
    const events = [
      { id: 1, sceneSlug: 'feast', deleted: false },
      { id: 2, sceneSlug: 'raid', deleted: false },
      { id: 3, sceneSlug: 'feast', deleted: false },
      { id: 4, sceneSlug: 'cancelled', deleted: true },
      { id: 5, sceneSlug: null, deleted: false },
    ]
    const scenes = [
      { slug: 'raid', data: { name: 'Raid', status: 'available' } },
      { slug: 'feast', data: { name: 'Feast', status: 'ready' } },
      { slug: 'cancelled', data: { name: 'Cancelled' } },
      { slug: 'unplayed', data: { name: 'Unplayed' } },
    ]
    const put = vi.fn(async () => ({}))
    const get = vi.fn(async (url: string) => url.includes('/timeline') ? events : scenes)
    const wrapper = mount(compileComponent('components/RecapScenesStep.vue', { useApi: () => ({ get, put }) }), {
      props: { sessionId: 7 }, global: { stubs: { NuxtLink } },
    })
    await flushPromises()
    expect(wrapper.findAll('.ui-row-title').map(a => a.text())).toEqual(['Feast', 'Raid'])

    await wrapper.get('[aria-label="Archive Raid"]').trigger('click')
    await flushPromises()
    expect(put).toHaveBeenCalledWith('/api/vault/scene/raid', { data: { status: 'archived' } })
    expect(wrapper.find('[aria-label="Unarchive Raid"]').exists()).toBe(true)
  })
})
