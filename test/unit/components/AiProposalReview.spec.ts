// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const howl = { id: 'howl', name: 'Howl', type: 'action', fearCost: 1, description: 'A chilling howl.', trigger: '', steps: [{ do: 'fear', amount: 1 }] }
const changes = [
  { field: 'difficulty', old: 0, new: 12 },
  { field: 'tags', old: null, new: ['beast', 'heath'] },
  { field: 'actions', old: null, new: [howl] },
]

describe('AiProposalReview', () => {
  let wrapper: VueWrapper
  afterEach(() => { wrapper?.unmount(); vi.unstubAllGlobals() })

  async function create(put = vi.fn(async () => ({}))) {
    vi.stubGlobal('refreshNuxtData', vi.fn())
    const state = ref({ reviewingProposalId: 3 })
    const api = { get: vi.fn(async () => ({ id: 3, entityType: 'adversary', slug: 'wolf', changes: JSON.stringify(changes), reasoning: '', status: 'pending', attachImage: null })), put }
    const review = compileComponent('components/AiProposalReview.vue', {
      useAiChat: () => ({ state, closeProposalReview: vi.fn(), notifyDataChanged: vi.fn() }),
      useApi: () => api,
      useEntityName: () => ({ name: ref(''), data: ref(null) }),
      useEntityColor: () => computed(() => ({ color: 'red', bg: 'navy' })),
      refreshNuxtData: vi.fn(),
    })
    wrapper = mount(review, { global: { stubs: { EntityBanner: true }, components: { FeatureLines: compileComponent('components/FeatureLines.vue', {}) } } })
    await flushPromises()
    return api
  }
  const field = (name: string) => wrapper.get(`textarea[aria-label="${name} (proposed)"]`)
  const applyBtn = () => wrapper.findAll('button').find(b => b.text().startsWith('Apply'))!

  it('shows features as rule lines, edits them as JSON, and keeps 0 as a real old value', async () => {
    await create()
    expect(wrapper.get('.feature-preview').text()).toContain('Howl')
    expect(wrapper.get('.feature-preview').text()).toContain('Fear')
    expect(JSON.parse((field('actions').element as HTMLTextAreaElement).value)).toEqual([howl])
    expect(wrapper.findAll('.field-old').map(o => o.text())[0]).toBe('0')
  })

  it('sends edited numbers and features back in their own type', async () => {
    const api = await create()
    await field('difficulty').setValue('13')
    await field('actions').setValue(JSON.stringify([{ ...howl, name: 'Long Howl' }]))
    await applyBtn().trigger('click')
    await flushPromises()
    const { decisions } = (api.put.mock.calls[0] as unknown as [string, { decisions: Array<{ field: string; finalValue?: unknown }> }])[1]
    expect(decisions.find(d => d.field === 'difficulty')?.finalValue).toBe(13)
    expect(decisions.find(d => d.field === 'actions')?.finalValue).toEqual([{ ...howl, name: 'Long Howl' }])
    expect(decisions.find(d => d.field === 'tags')?.finalValue).toBeUndefined()
  })

  it('blocks a broken edit and shows the server error instead of closing', async () => {
    const put = vi.fn(async () => { throw new Error('Invalid encounter field: tier') })
    await create(put)
    await field('difficulty').setValue('twelve')
    await applyBtn().trigger('click')
    expect(wrapper.get('.apply-error').text()).toBe('difficulty must be a number.')
    expect(put).not.toHaveBeenCalled()
    await field('difficulty').setValue('12')
    await applyBtn().trigger('click')
    await flushPromises()
    expect(wrapper.get('.apply-error').text()).toBe('Invalid encounter field: tier')
  })
})
