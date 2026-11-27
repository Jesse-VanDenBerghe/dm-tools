// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, Suspense } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const Picker = defineComponent({ name: 'EntityPickerPopover', props: ['visible', 'label'], emits: ['select', 'close'], setup: () => () => h('div') })

describe('Quill @ mentions', () => {
  it('opens the picker on @, inserts the name and sends the mentions still in the text', async () => {
    const sendMessage = vi.fn(async () => {})
    const state = ref({ isOpen: true, activeConversationId: 1, conversations: [{ id: 1, label: 'Prep' }], messages: [], isStreaming: false, needsScroll: false })
    const Panel = compileComponent('components/AiChatPanel.vue', {
      useAiChat: () => ({ state, loadConversations: async () => {}, createConversation: vi.fn(), switchConversation: vi.fn(), deleteConversation: vi.fn(), sendMessage, openProposalReview: vi.fn() }),
    })
    const wrapper = mount(defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(Panel) }) }), {
      global: { stubs: { EntityPickerPopover: Picker, EntitySearch: true, Transition: false, AiProposalCard: true } },
    })
    await flushPromises()
    const input = wrapper.get('textarea')
    await input.setValue('What does ')
    ;(input.element as HTMLTextAreaElement).setSelectionRange(10, 10)
    await input.trigger('keydown', { key: '@' })
    const picker = wrapper.getComponent(Picker)
    expect(picker.props('visible')).toBe(true)
    picker.vm.$emit('select', { entityType: 'npc', entitySlug: 'thorbjorg', name: 'Thorbjörg' })
    picker.vm.$emit('select', { entityType: 'location', entitySlug: 'ravnvik', name: 'Ravnvik' })
    await flushPromises()
    // the second mention was removed from the text before sending
    await input.setValue('What does @Thorbjörg want?')
    await input.trigger('keydown', { key: 'Enter' })
    expect(sendMessage).toHaveBeenCalledWith('What does @Thorbjörg want?', undefined, undefined, [{ entityType: 'npc', entitySlug: 'thorbjorg', name: 'Thorbjörg' }])
    wrapper.unmount()
  })
})
