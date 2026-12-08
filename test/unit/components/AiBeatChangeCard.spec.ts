// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, Suspense } from 'vue'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'
import type { BeatChangePayload } from '~/utils/beatChange'

function mountCard(change: BeatChangePayload) {
  const Card = compileComponent('components/AiBeatChangeCard.vue', {
    useEntityName: () => ({ name: ref('4. Settle Up'), data: ref(null) }),
    useEntityColor: () => ({ color: '#c4844a' }),
  })
  return mount(Card, {
    props: { change },
    global: { stubs: { NuxtLink: RouterLinkStub } },
  })
}

describe('AiBeatChangeCard', () => {
  it('renders a compact clamped scene beat card that expands on click', async () => {
    const wrapper = mountCard({
      action: 'create',
      kind: 'beat',
      sceneSlug: 'scene-4-settle-up',
      after: {
        id: 1,
        description: 'Hale takes a nervous sip and shifts into the [[Bear]].',
        anchorHeader: 'Mid-Fight',
        sortOrder: 0,
      },
    })
    expect(wrapper.text()).toContain('Scene beat')
    expect(wrapper.text()).toContain('Added')
    expect(wrapper.text()).toContain('Saved')
    expect(wrapper.text()).toContain('4. Settle Up')
    expect(wrapper.text()).toContain('Hale takes a nervous sip and shifts into the [[Bear]].')
    expect(wrapper.text()).toContain('Section: Mid-Fight')
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toBe('/world/scene/scene-4-settle-up')

    expect(wrapper.find('.visual-preview').classes()).toContain('clamped')
    expect(wrapper.get('.expand-btn').attributes('aria-expanded')).toBe('false')
    await wrapper.get('.expand-btn').trigger('click')
    expect(wrapper.find('.visual-preview').classes()).not.toContain('clamped')
    expect(wrapper.get('.expand-btn').attributes('aria-expanded')).toBe('true')
    await wrapper.get('.visual-block').trigger('click')
    expect(wrapper.find('.visual-preview').classes()).toContain('clamped')
    wrapper.unmount()
  })

  it('renders word-level diff and section change pills on scene beat update', () => {
    const wrapper = mountCard({
      action: 'update',
      kind: 'beat',
      sceneSlug: 'scene-4-settle-up',
      before: {
        id: 2,
        description: 'Gary calls for a bear.',
        anchorHeader: null,
        sortOrder: 0,
      },
      after: {
        id: 2,
        description: 'Gary triggers Shift and Hale becomes a bear.',
        anchorHeader: 'Escalation',
        sortOrder: 0,
      },
    })
    expect(wrapper.text()).toContain('Updated')
    expect(wrapper.find('del.diff-del').exists()).toBe(true)
    expect(wrapper.find('ins.diff-add').exists()).toBe(true)
    expect(wrapper.text()).toContain('Section: Unanchored → Escalation')
    wrapper.unmount()
  })

  it('renders deleted scene beats with struck-through preview', () => {
    const wrapper = mountCard({
      action: 'delete',
      kind: 'beat',
      sceneSlug: 'scene-4-settle-up',
      before: { id: 3, description: 'Old scrapped beat' },
    })
    expect(wrapper.text()).toContain('Removed')
    expect(wrapper.find('.visual-del .diff-del').text()).toBe('Old scrapped beat')
    wrapper.unmount()
  })

  it('renders parent beat context for beat outcome updates and titles for scene outcomes', () => {
    const outcomeWrapper = mountCard({
      action: 'update',
      kind: 'beat_outcome',
      sceneSlug: 'scene-4-settle-up',
      beatDescription: 'PCs splash water on Hale',
      before: { id: 7, description: 'Hale ignores it.' },
      after: { id: 7, description: 'Hale snaps out of the bear form.' },
    })
    expect(outcomeWrapper.text()).toContain('Beat outcome')
    expect(outcomeWrapper.text()).toContain('On beat: PCs splash water on Hale')
    expect(outcomeWrapper.find('del.diff-del').text()).toContain('ignores it')
    expect(outcomeWrapper.find('ins.diff-add').text()).toContain('snaps out of the bear form')
    outcomeWrapper.unmount()

    const sceneOutcomeWrapper = mountCard({
      action: 'create',
      kind: 'scene_outcome',
      sceneSlug: 'scene-4-settle-up',
      after: { id: 8, title: 'Truce at Closing Time', description: 'The tavern settles.' },
    })
    expect(sceneOutcomeWrapper.text()).toContain('Scene outcome')
    expect(sceneOutcomeWrapper.find('.visual-title').text()).toBe('Truce at Closing Time')
    expect(sceneOutcomeWrapper.find('.visual-body').text()).toBe('The tavern settles.')
    sceneOutcomeWrapper.unmount()
  })
})

describe('AiChatPanel beat change rendering', () => {
  it('renders beat_change cards instead of redundant tool rows and synthesizes cards for standalone tool rows', async () => {
    const cardChanges: BeatChangePayload[] = []
    const CardStub = defineComponent({
      name: 'AiBeatChangeCard',
      props: ['change'],
      setup(props) {
        return () => {
          cardChanges.push(props.change as BeatChangePayload)
          return h('div', { class: 'beat-card-stub' }, `${props.change.action}:${props.change.kind}:${props.change.sceneSlug}`)
        }
      },
    })
    const Picker = defineComponent({ name: 'EntityPickerPopover', props: ['visible', 'label'], setup: () => () => h('div') })

    const state = ref({
      isOpen: true,
      activeConversationId: 1,
      conversations: [{ id: 1, label: 'Prep' }],
      isStreaming: false,
      needsScroll: false,
      messages: [
        { id: 'u1', role: 'user', content: 'Update the beat', timestamp: 1 },
        { id: 't1', role: 'tool', content: 'Using update_scene_beat', tool: 'update_scene_beat', args: { sceneSlug: 'scene-4', beatId: 2, description: 'After' }, timestamp: 2 },
        { id: 'bc1', role: 'beat_change', content: '', beatChange: { action: 'update', kind: 'beat', sceneSlug: 'scene-4', before: { id: 2, description: 'Before' }, after: { id: 2, description: 'After' } }, timestamp: 3 },
        { id: 'a1', role: 'assistant', content: 'Done.', timestamp: 4 },
        { id: 'u2', role: 'user', content: 'Legacy Claude turn', timestamp: 5 },
        { id: 't2', role: 'tool', content: 'Using create_scene_beat', tool: 'mcp__dm-tools__create_scene_beat', args: { sceneSlug: 'scene-1', description: 'Toast' }, timestamp: 6 },
      ],
    })

    const Panel = compileComponent('components/AiChatPanel.vue', {
      useAiChat: () => ({ state, loadConversations: async () => {}, createConversation: vi.fn(), switchConversation: vi.fn(), deleteConversation: vi.fn(), sendMessage: vi.fn(), openProposalReview: vi.fn() }),
    })

    const wrapper = mount(defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(Panel) }) }), {
      global: {
        stubs: {
          EntityPickerPopover: Picker,
          EntitySearch: true,
          Transition: false,
          AiProposalCard: true,
          AiBeatChangeCard: CardStub,
        },
      },
    })
    await flushPromises()

    expect(wrapper.findAll('.beat-card-stub').map(el => el.text())).toEqual([
      'update:beat:scene-4',
      'create:beat:scene-1',
    ])
    expect(wrapper.findAll('.tool-indicator')).toHaveLength(0)
    expect(cardChanges[0]?.before?.description).toBe('Before')
    expect(cardChanges[1]?.after?.description).toBe('Toast')
    wrapper.unmount()
  })
})
