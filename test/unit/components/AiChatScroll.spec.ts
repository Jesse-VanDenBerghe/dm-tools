// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, Suspense } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const Picker = defineComponent({ name: 'EntityPickerPopover', props: ['visible', 'label'], setup: () => () => h('div') })

describe('AiChatPanel scroll behavior', () => {
  const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight')
  const origClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')

  afterEach(() => {
    if (origScrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight)
    if (origClientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', origClientHeight)
  })

  it('scrolls to the bottom on initial load/reload and reveals a jump button when scrolled up', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => 1200 })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 400 })

    const state = ref({
      isOpen: true,
      activeConversationId: 1,
      conversations: [{ id: 1, label: 'Prep' }],
      messages: [
        { id: 'u1', role: 'user', content: 'Hello', timestamp: 1 },
        { id: 'a1', role: 'assistant', content: 'Hi!', timestamp: 2 },
      ],
      isStreaming: false,
      needsScroll: true,
    })

    const Panel = compileComponent('components/AiChatPanel.vue', {
      useAiChat: () => ({ state, loadConversations: async () => {}, createConversation: vi.fn(), switchConversation: vi.fn(), deleteConversation: vi.fn(), sendMessage: vi.fn(), openProposalReview: vi.fn() }),
    })

    const wrapper = mount(defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(Panel) }) }), {
      global: { stubs: { EntityPickerPopover: Picker, EntitySearch: true, Transition: false, AiProposalCard: true, AiBeatChangeCard: true } },
    })
    await flushPromises()

    const scroller = wrapper.get('.chat-messages')
    const el = scroller.element as HTMLElement
    expect(el.scrollTop).toBe(1200)
    expect(state.value.needsScroll).toBe(false)
    expect(wrapper.find('.scroll-bottom-btn').exists()).toBe(false)

    // Scroll up away from the bottom -> jump button appears
    el.scrollTop = 100
    await scroller.trigger('scroll')
    const btn = wrapper.get('.scroll-bottom-btn')
    expect(btn.attributes('aria-label')).toBe('Scroll to bottom')

    // Mock scrollTo and click the jump button -> scrolls to bottom and hides button
    const scrollToSpy = vi.fn((opts?: ScrollToOptions) => {
      if (opts && typeof opts.top === 'number') el.scrollTop = opts.top
    })
    el.scrollTo = scrollToSpy as unknown as HTMLElement['scrollTo']

    await btn.trigger('click')
    await flushPromises()
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 1200, behavior: 'smooth' })
    expect(el.scrollTop).toBe(1200)
    expect(wrapper.find('.scroll-bottom-btn').exists()).toBe(false)

    wrapper.unmount()
  })
})
