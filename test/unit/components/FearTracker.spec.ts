// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

describe('FearTracker', () => {
  it('steps Fear with + and -, within 0 to 12', async () => {
    const FearTracker = compileComponent('components/FearTracker.vue')
    const wrapper = mount(FearTracker, { props: { fear: 3 } })
    await wrapper.get('[aria-label="Add 1 Fear"]').trigger('click')
    await wrapper.get('[aria-label="Spend 1 Fear"]').trigger('click')
    expect(wrapper.emitted('update-fear')).toEqual([[4], [2]])
    await wrapper.setProps({ fear: 12 })
    expect(wrapper.get('[aria-label="Add 1 Fear"]').attributes('disabled')).toBeDefined()
    await wrapper.setProps({ fear: 0 })
    expect(wrapper.get('[aria-label="Spend 1 Fear"]').attributes('disabled')).toBeDefined()
  })
})
