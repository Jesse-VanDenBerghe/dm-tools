// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { TimelineToast } from '~/composables/useTimelineToasts'
import { compileComponent } from '../../utils/component'

describe('timeline toasts', () => {
  let wrapper: VueWrapper
  let notices: ReturnType<typeof ref<TimelineToast[]>>
  let dismiss: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers()
    notices = ref([])
    dismiss = vi.fn((id: string) => { notices.value = notices.value.filter(notice => notice.id !== id) })
    wrapper = mount(compileComponent('components/TimelineToastStack.vue', {
      useTimelineToasts: () => ({ notices, dismiss }),
    }), { global: { stubs: { Teleport: true, TransitionGroup: true } }, attachTo: document.body })
  })
  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  async function add(count = 1) {
    notices.value = Array.from({ length: count }, (_, index) => ({ id: `42:${index}`, content: `Action ${index} recorded` }))
    await flushPromises()
  }

  it('shows readable content in a polite live region without taking focus', async () => {
    const prior = document.createElement('button')
    document.body.append(prior)
    prior.focus()
    await add()
    expect(wrapper.get('[aria-live="polite"]').attributes('aria-label')).toBe('Timeline updates')
    expect(wrapper.get('.timeline-toast').text()).toContain('Added to timeline')
    expect(wrapper.get('.timeline-toast').text()).toContain('Action 0 recorded')
    expect(document.activeElement).toBe(prior)
    expect(wrapper.get('button').attributes('aria-label')).toContain('Dismiss timeline update')
    prior.remove()
  })

  it('expires after six seconds and supports immediate dismissal', async () => {
    await add(2)
    await wrapper.findAll('button')[0].trigger('click')
    expect(dismiss).toHaveBeenCalledWith('42:0')
    await vi.advanceTimersByTimeAsync(5999)
    expect(wrapper.findAll('.timeline-toast')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.findAll('.timeline-toast')).toHaveLength(0)
  })

  it('queues a burst so each toast receives its full display time', async () => {
    await add(4)
    expect(wrapper.findAll('.timeline-toast')).toHaveLength(3)
    expect(wrapper.text()).not.toContain('Action 3 recorded')
    await vi.advanceTimersByTimeAsync(6000)
    expect(wrapper.findAll('.timeline-toast')).toHaveLength(1)
    expect(wrapper.text()).toContain('Action 3 recorded')
    await vi.advanceTimersByTimeAsync(5999)
    expect(wrapper.findAll('.timeline-toast')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.find('.timeline-toast').exists()).toBe(false)
  })

  it('pauses expiry while hovered and resumes with the remaining time', async () => {
    await add()
    await vi.advanceTimersByTimeAsync(2000)
    await wrapper.get('.timeline-toasts').trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(10000)
    expect(wrapper.find('.timeline-toast').exists()).toBe(true)
    await wrapper.get('.timeline-toasts').trigger('mouseleave')
    await vi.advanceTimersByTimeAsync(3999)
    expect(wrapper.find('.timeline-toast').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.find('.timeline-toast').exists()).toBe(false)
  })

  it('pauses on keyboard focus and cleans up timers when unmounted', async () => {
    await add()
    await wrapper.get('button').trigger('focusin')
    await vi.advanceTimersByTimeAsync(10000)
    expect(wrapper.find('.timeline-toast').exists()).toBe(true)
    await wrapper.get('button').trigger('focusout', { relatedTarget: null })
    await flushPromises()
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('resumes queued notices after dismissing a focused toast', async () => {
    await add(2)
    wrapper.findAll('button')[0].element.focus()
    await flushPromises()
    await wrapper.findAll('button')[0].trigger('click')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(6000)
    expect(notices.value).toEqual([])
  })
})
