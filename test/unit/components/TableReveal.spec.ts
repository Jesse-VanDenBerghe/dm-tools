// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

describe('TableReveal', () => {
  // happy-dom never loads images; an "already complete, zero-size" image would count as failed.
  beforeAll(() => { Object.defineProperty(HTMLImageElement.prototype, 'complete', { value: false, configurable: true }) })
  it('swapping the reveal replaces the picture and caption at once, without waiting on any transition', async () => {
    const w = mount(compileComponent('components/TableReveal.vue', {}), {
      props: { reveal: { url: '/api/table/images/a.png', label: 'Alpha' } },
      global: { stubs: { transition: false } },
    })
    expect(w.find('img').attributes('src')).toBe('/api/table/images/a.png')
    const backdrop = w.find('.reveal').element
    await w.setProps({ reveal: { url: '/api/table/images/b.png', label: 'Beta' } })
    expect(w.findAll('figure')).toHaveLength(1)
    expect(w.find('img').attributes('src')).toBe('/api/table/images/b.png')
    expect(w.find('.reveal').element).toBe(backdrop) // the backdrop is not re-created, so the map stays dimmed
  })

  it('renders nothing without a reveal', async () => {
    const w = mount(compileComponent('components/TableReveal.vue', {}), { props: { reveal: null }, global: { stubs: { transition: false } } })
    expect(w.find('.reveal').exists()).toBe(false)
  })
})
