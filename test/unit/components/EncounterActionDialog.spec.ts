// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { EncounterAction, EncounterActionRecord, EncounterActionSource } from '~/types/encounterActions'
import { compileComponent } from '../../utils/component'

const pc = { id: 1, sessionId: 42, name: 'Barnacle', isPlayer: true, pcSlug: 'barnacle', maxHp: 6, currentHp: 6, maxStress: 3, currentStress: 0, armorSlots: 0, armorSlotsUsed: 3, currentHope: 2, conditions: '', notes: '', evasion: 13, thresholdMajor: 6, thresholdSevere: 10 }
const enemy = { ...pc, id: 2, name: 'Outlaw', isPlayer: false, pcSlug: null }
const action: EncounterAction = { id: 'rally', name: 'Rally allies', type: 'action', fearCost: 1, description: 'Bring allies into the spotlight.', trigger: '' }
const source: EncounterActionSource = { kind: 'adversary', combatantId: 2 }
const pendingRecord: EncounterActionRecord = {
  id: 15, sessionId: 42, status: 'pending', source, sourceName: 'Outlaw', action,
  target: null, attack: null, damage: null, hit: null, resolution: null, after: null,
  useArmor: false, fearBefore: null, fearAfter: null, sceneSlug: 'ambush',
  createdAt: '2026-09-30T12:00:00Z', appliedAt: null, timelineEventId: null,
}
const appliedRecord: EncounterActionRecord = { ...pendingRecord, status: 'applied', fearBefore: 5, fearAfter: 4, appliedAt: '2026-09-30T12:01:00Z', timelineEventId: 31 }

describe('encounter action dialog', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())
  async function createDialog(props: Record<string, unknown> = {}) {
    const api = {
      post: vi.fn(async (url: string) => url.endsWith('/apply') ? appliedRecord : pendingRecord),
      get: vi.fn(async () => ({ ...appliedRecord, pcSyncPending: true })),
    }
    wrapper = mount(compileComponent('components/EncounterActionDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, fear: 5, combatants: [pc, enemy], source, sourceName: 'Outlaw', action, ...props },
      global: { stubs: { Teleport: true, WikilinkBody: true } },
      attachTo: document.body,
    })
    await flushPromises()
    return api
  }
  function button(text: string) {
    const result = wrapper.findAll('button').find(item => item.text() === text)
    if (!result) throw new Error(`Missing button: ${text}`)
    return result
  }

  it('previews manual effects without spending Fear, then applies the saved action', async () => {
    const api = await createDialog()
    expect(wrapper.text()).toContain('spent only on Apply')
    expect(wrapper.text()).toContain('does not infer HP')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/combat/actions', { sessionId: 42, source, actionId: 'rally' })
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('Nothing has changed yet')
    await button('Apply action').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenLastCalledWith('/api/combat/actions/15/apply', { sessionId: 42, useArmor: false })
    expect(wrapper.emitted('applied')).toEqual([[appliedRecord]])
    expect(wrapper.get('.fear-summary').text()).toContain('5')
    expect(wrapper.get('.fear-summary').text()).toContain('4')
    expect(wrapper.emitted('close')).toEqual([[]])
    expect(wrapper.find('footer').exists()).toBe(false)
  })

  it('can record an environment reaction with an optional selected target', async () => {
    const environment: EncounterActionSource = { kind: 'environment', referenceId: 8 }
    const api = await createDialog({ source: environment, sourceName: 'Raging river', action: { ...action, type: 'reaction', trigger: 'A hero enters the water' } })
    expect(wrapper.text()).toContain('A hero enters the water')
    await wrapper.get('select').setValue('1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/combat/actions', { sessionId: 42, source: environment, actionId: 'rally', targetId: 1 })
  })

  it('requires a living player for attacks and preserves the dropped target', async () => {
    const strike: EncounterAction = { ...action, id: 'strike', type: 'attack', modifier: 3, damage: '1d8+2', damageType: 'magic', range: 'close' }
    const api = await createDialog({ action: strike, initialTargetId: 1, combatants: [pc, enemy, { ...pc, id: 3, currentHp: 0 }] })
    expect(wrapper.get('select').element.value).toBe('1')
    expect(wrapper.findAll('select')[0].findAll('option').map(option => option.attributes('value'))).toEqual(['', '1'])
    await wrapper.findAll('select')[1].setValue('advantage')
    await wrapper.get('form').trigger('submit')
    expect(api.post).toHaveBeenCalledWith('/api/combat/actions', { sessionId: 42, source, actionId: 'strike', targetId: 1, advantage: 'advantage' })
  })

  it('previews player armor without relying on stored armor slots', async () => {
    const api = await createDialog({ action: { ...action, type: 'attack' }, initialTargetId: 1 })
    api.post.mockResolvedValueOnce({
      ...pendingRecord, action: { ...action, type: 'attack', damageType: 'magic' }, target: pc, hit: true,
      attack: { expression: 'd20+3', dice: [{ sides: 20, values: [13] }], total: 16, modifier: 3, manual: false, critical: false },
      damage: { expression: '1d8+2', dice: [{ sides: 8, values: [6] }], total: 8, modifier: 2, manual: false, critical: false },
    })
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('.hp-result').text()).toContain('4 HP')
    await wrapper.get('input[type="checkbox"]').setValue(true)
    expect(wrapper.get('.hp-result').text()).toContain('5 HP')
    await button('Apply action').trigger('click')
    expect(api.post).toHaveBeenLastCalledWith('/api/combat/actions/15/apply', { sessionId: 42, useArmor: true })
  })

  it('blocks insufficient Fear before preparation and when the pool changes before Apply', async () => {
    const api = await createDialog({ fear: 0 })
    expect(button('Review action').attributes('disabled')).toBeDefined()
    await wrapper.get('form').trigger('submit')
    expect(api.post).not.toHaveBeenCalled()
    await wrapper.setProps({ fear: 1 })
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    await wrapper.setProps({ fear: 0 })
    expect(button('Apply action').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('Not enough Fear')
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('allows zero-cost actions and keeps passives unactivatable', async () => {
    const api = await createDialog({ fear: 0, action: { ...action, fearCost: 0 } })
    expect(button('Review action').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('.fear-summary').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('0 Fear')
    await wrapper.setProps({ action: { ...action, type: 'passive' } })
    await wrapper.get('form').trigger('submit')
    expect(api.post).not.toHaveBeenCalled()
  })

  it('cancels drafts without applying and closes on Escape with focus restoration', async () => {
    const prior = document.createElement('button')
    document.body.append(prior)
    prior.focus()
    const api = await createDialog()
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(api.post).toHaveBeenCalledTimes(1)
    wrapper.unmount()
    expect(document.activeElement).toBe(prior)
    prior.remove()
  })

  it('surfaces server errors without rerolling or claiming success', async () => {
    const api = await createDialog()
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    api.post.mockRejectedValueOnce(new Error('Not enough Fear'))
    await button('Apply action').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Not enough Fear')
    expect(wrapper.emitted('applied')).toBeUndefined()
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(button('Apply action').exists()).toBe(true)
  })

  it('retries PC sync using the saved action without spending Fear again', async () => {
    const api = await createDialog()
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    api.post.mockRejectedValueOnce(Object.assign(new Error('Sync failed'), { data: { data: { applied: true, actionId: 15 } } }))
    await button('Apply action').trigger('click')
    await flushPromises()
    expect(api.get).toHaveBeenCalledWith('/api/combat/actions/15?sessionId=42')
    expect(wrapper.text()).toContain('HP and Fear will not be applied again')
    expect(wrapper.emitted('close')).toBeUndefined()
    await wrapper.setProps({ fear: 0 })
    await button('Retry character sync').trigger('click')
    expect(api.post).toHaveBeenLastCalledWith('/api/combat/actions/15/apply', { sessionId: 42, useArmor: false })
    await flushPromises()
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('reopens saved history independently of living sources or current Fear', async () => {
    const api = await createDialog({ record: appliedRecord, source: undefined, action: undefined, combatants: [], fear: 0 })
    expect(wrapper.text()).toContain('Rally allies')
    expect(wrapper.text()).toContain('Outlaw')
    expect(wrapper.find('footer').exists()).toBe(false)
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(document.activeElement).toBe(wrapper.get('[aria-label="Close action"]').element)
    await wrapper.get('[aria-label="Close action"]').trigger('click')
    expect(wrapper.emitted('close')).toEqual([[]])
    expect(wrapper.find('form').exists()).toBe(false)
    expect(api.post).not.toHaveBeenCalled()
  })
  it('hides zero costs in preview and history while preserving normal application', async () => {
    const free = { ...action, fearCost: 0 }
    const api = await createDialog({ fear: 0, action: free })
    api.post.mockResolvedValueOnce({ ...pendingRecord, action: free })
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.fear-summary').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('spend Fear')
    await button('Apply action').trigger('click')
    expect(api.post).toHaveBeenLastCalledWith('/api/combat/actions/15/apply', { sessionId: 42, useArmor: false })
    wrapper.unmount()
    await createDialog({ record: { ...appliedRecord, action: free, fearAfter: 5 } })
    expect(wrapper.find('.fear-summary').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Fear spend')
  })
})
