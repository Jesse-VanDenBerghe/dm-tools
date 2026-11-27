// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const ThreadCard = compileComponent('components/ThreadCard.vue', {})
const thread = { id: 7, title: 'Who sent the Heath-Men?', priority: 'active', status: 'active' }

describe('thread scene links', () => {
  it('shows scenes outside this session and emits link and unlink', async () => {
    const wrapper = mount(ThreadCard, {
      props: {
        thread,
        linkedScenes: [
          { slug: 'act-two', name: 'Act Two', role: 'target' },
          { slug: 'act-five', name: 'Act Five', role: null },
        ],
      },
    })
    const rows = wrapper.findAll('.linked-scene-row')
    expect(rows[0]!.text()).toContain('target')
    expect(rows[1]!.text()).toContain('not this session')
    expect(rows[1]!.classes()).toContain('outside')

    await wrapper.get('.link-scene-btn').trigger('click')
    await wrapper.get('[aria-label="Unlink Act Five"]').trigger('click')
    expect(wrapper.emitted('linkScene')).toEqual([[7]])
    expect(wrapper.emitted('unlinkScene')).toEqual([[7, 'act-five']])
  })

  it('offers link and create when nothing is linked', () => {
    const wrapper = mount(ThreadCard, { props: { thread, linkedScenes: [] } })
    expect(wrapper.text()).toContain('No scene linked')
    expect(wrapper.find('.link-scene-btn').exists()).toBe(true)
    expect(wrapper.find('.create-scene-btn').exists()).toBe(true)
  })
})
