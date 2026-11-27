// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const NuxtLink = defineComponent({ props: ['to'], setup: (props, { slots, attrs }) => () => h('a', { ...attrs, href: props.to }, slots.default?.()) })

describe('RunShortcut', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  async function create(path: string, running: unknown) {
    const route = reactive({ path, fullPath: path })
    const shortcut = compileComponent('components/RunShortcut.vue', { useApi: () => ({ get: async () => running }), useRoute: () => route })
    wrapper = mount(shortcut, { global: { stubs: { NuxtLink } } })
    await flushPromises()
    return route
  }

  it('links back to the running session everywhere but its Run page', async () => {
    const route = await create('/world/adversary', { id: 19, title: 'session-19' })
    expect(wrapper.get('a').attributes('href')).toBe('/sessions/19/run')
    expect(wrapper.text()).toContain('session-19')
    route.path = route.fullPath = '/sessions/19/run'
    await flushPromises()
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('stays hidden without a running session', async () => {
    await create('/', null)
    expect(wrapper.find('a').exists()).toBe(false)
  })
})
