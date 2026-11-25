// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import type { TimelineEvent } from '~/server/utils/db'
import { compileComponent } from '../../utils/component'

const event: TimelineEvent = {
  id: 10, sessionId: 42, eventType: 'combat_attack', content: 'Outlaw -> Barnacle · Claws · Hit · 1 HP',
  editedContent: null, deleted: false, entityRef: null, beatId: null, noteKind: null,
  sceneSlug: 'ambush', metadata: { attackId: 12 }, followUpId: null, createdAt: '2026-09-30 12:00:00',
}

describe('combat attack timeline links', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())
  function createTimeline(collapsed = false) {
    wrapper = mount(compileComponent('components/RunTimeline.vue', {}), {
      props: { events: [event], collapsed },
      global: { stubs: { Teleport: true, EntityPickerPopover: true } },
    })
  }
  it('opens the saved attack from its readable timeline entry', async () => {
    createTimeline()
    expect(wrapper.get('.attack-link').text()).toContain('Outlaw -> Barnacle')
    await wrapper.get('.attack-link').trigger('click')
    expect(wrapper.emitted('inspect-attack')).toEqual([[12]])
  })
  it('keeps quick capture available while the feed is collapsed', async () => {
    createTimeline(true)
    expect(wrapper.find('.timeline-list').exists()).toBe(false)
    expect(wrapper.find('.note-input').exists()).toBe(true)
    await wrapper.get('.timeline-header').trigger('click')
    expect(wrapper.emitted('toggle')).toEqual([[]])
    await wrapper.setProps({ collapsed: false })
    expect(wrapper.find('.attack-link').exists()).toBe(true)
  })
  it('opens configured actions in their own history without colliding with attack IDs', async () => {
    createTimeline()
    await wrapper.setProps({ events: [{ ...event, eventType: 'combat_action', content: 'River · Undertow · 1 Fear', metadata: { actionId: 12 } }] })
    expect(wrapper.get('.attack-link').text()).toContain('View action')
    await wrapper.get('.attack-link').trigger('click')
    expect(wrapper.emitted('inspect-action')).toEqual([[12]])
    expect(wrapper.emitted('inspect-attack')).toBeUndefined()
  })
})
