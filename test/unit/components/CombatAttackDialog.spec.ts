// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { CombatAttackParticipant, CombatAttackRecord } from '~/types/combat'
import { compileComponent } from '../../utils/component'
import { resolveDaggerheartDamage } from '~/utils/daggerheart'

const pc = { id: 1, sessionId: 42, name: 'Barnacle', isPlayer: true, pcSlug: 'barnacle', maxHp: 6, currentHp: 6, maxStress: 3, currentStress: 0, armorSlots: 3, armorSlotsUsed: 0, currentHope: 2, conditions: '', notes: '', evasion: 13, thresholdMajor: 6, thresholdSevere: 10 }
const enemy = { ...pc, id: 2, name: 'Outlaw', isPlayer: false, pcSlug: null, armorSlots: 0 }
const snapshot = (c: typeof pc | typeof enemy): CombatAttackParticipant => ({
  id: c.id, name: c.name, isPlayer: c.isPlayer, evasion: c.evasion, thresholdMajor: c.thresholdMajor,
  thresholdSevere: c.thresholdSevere, currentHp: c.currentHp, currentStress: c.currentStress,
  maxStress: c.maxStress, armorSlots: c.armorSlots, armorSlotsUsed: c.armorSlotsUsed, conditions: c.conditions,
})
const pendingRecord: CombatAttackRecord = {
  id: 12, sessionId: 42, status: 'pending', attacker: snapshot(enemy), target: snapshot(pc),
  actionName: 'Claws', attack: { expression: '1d20+2', dice: [{ sides: 20, values: [12] }], modifier: 2, total: 14, critical: false, manual: false },
  damage: { expression: '1d8+3', dice: [{ sides: 8, values: [5] }], modifier: 3, total: 8, critical: false, manual: false },
  hit: true, sceneSlug: 'ambush', createdAt: '2026-09-30T12:00:00Z', appliedAt: null,
  resolution: null, after: null, useArmor: false, timelineEventId: null,
}
const appliedRecord: CombatAttackRecord = {
  ...pendingRecord, status: 'applied', appliedAt: '2026-09-30T12:01:00Z', useArmor: true, timelineEventId: 10,
  resolution: resolveDaggerheartDamage({ damage: 8, thresholdMajor: 6, thresholdSevere: 10, useArmor: true, armorAvailable: true }),
  after: { ...snapshot(pc), currentHp: 5 },
}
const profile = { combatantId: 2, actions: [{ id: 'standard', name: 'Claws', modifier: 2, damage: '1d8+3', damageType: 'physical', range: 'melee' }], features: '## Features\nAmbush from cover.', statBlock: null }

describe('contextual attack dialog', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())
  async function createDialog(extra: Record<string, unknown> = {}) {
    const api = {
      post: vi.fn(async (url: string) => url.endsWith('/apply') ? appliedRecord : pendingRecord),
      get: vi.fn(async () => ({ ...appliedRecord, pcSyncPending: true })),
    }
    wrapper = mount(compileComponent('components/CombatAttackDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, attacker: enemy, target: pc, attackerProfile: profile, fear: 5, ...extra },
      global: { stubs: { Teleport: true, WikilinkBody: true, CombatActionList: true }, components: { ChoiceChips: compileComponent('components/ChoiceChips.vue', {}) } },
      attachTo: document.body,
    })
    await flushPromises()
    return api
  }
  function button(text: string) {
    const result = wrapper.findAll('button').find(item => item.text() === text)
    if (!result) throw new Error(`Button not found: ${text}`)
    return result
  }
  function field(text: string) {
    const label = wrapper.findAll('label').find(item => item.text().startsWith(text))
    if (!label) throw new Error(`Field not found: ${text}`)
    return label.get('input')
  }

  it('rolls a canonical adversary attack and previews armor before explicitly applying once', async () => {
    const api = await createDialog()
    await button('Roll attack & damage').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/combat/attacks', { sessionId: 42, attackerId: 2, targetId: 1, actionId: 'standard', advantage: 'normal' })
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(wrapper.get('.hp-result').text()).toContain('HP 6')
    expect(wrapper.get('.hp-result').text()).toContain('4')
    await field('Player uses armor').setValue(true)
    expect(wrapper.get('.hp-result').text()).toContain('5')
    expect(wrapper.get('.threshold-guide .current').text()).toContain('Minor')
    expect(wrapper.get('.mitigation-note').text()).toContain('minor (1 HP)')
    await button('Apply result').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenLastCalledWith('/api/combat/attacks/12/apply', { sessionId: 42, useArmor: true })
    expect(wrapper.emitted('applied')).toEqual([[appliedRecord]])
    expect(wrapper.emitted('close')).toEqual([[]])
    expect(wrapper.find('footer').exists()).toBe(false)
    expect(wrapper.find('.armor-choice').exists()).toBe(false)
  })

  it('uses entered player rolls and final critical damage without rolling or doubling them', async () => {
    const api = await createDialog({ attacker: pc, target: enemy, attackerProfile: undefined, targetProfile: profile })
    await field('Attack total').setValue('5')
    await field('Critical success').setValue(true)
    await field('Final rolled damage').setValue('22')
    await field('Weapon or action').setValue('Broadsword')
    await button('Resolve attack').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/combat/attacks', { sessionId: 42, attackerId: 1, targetId: 2, actionName: 'Broadsword', attackTotal: 5, damage: 22, critical: true })
  })

  it('records misses without damage or armor options', async () => {
    const api = await createDialog()
    const miss = { ...pendingRecord, hit: false, damage: null, attack: { ...pendingRecord.attack, total: 10 } }
    api.post.mockResolvedValueOnce(miss)
    await button('Roll attack & damage').trigger('click')
    await flushPromises()
    expect(wrapper.get('.hit-label').text()).toBe('Miss')
    expect(wrapper.find('.armor-choice').exists()).toBe(false)
    await button('Record miss').trigger('click')
    expect(api.post).toHaveBeenLastCalledWith('/api/combat/attacks/12/apply', { sessionId: 42, useArmor: false })
    await flushPromises()
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('does not apply or log anything when the pending result is cancelled', async () => {
    const api = await createDialog()
    await button('Roll attack & damage').trigger('click')
    await flushPromises()
    await button('Cancel').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(wrapper.emitted('applied')).toBeUndefined()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('shows immutable history without roll or apply controls even when live target stats differ', async () => {
    const api = await createDialog({ record: appliedRecord, target: { ...pc, currentHp: 1, thresholdMajor: 50 } })
    expect(wrapper.get('.hp-result').text()).toContain('HP 6')
    expect(wrapper.get('.hp-result').text()).toContain('5')
    expect(wrapper.get('.threshold-guide').text()).toContain('Major ≥ 6')
    expect(wrapper.text()).toContain('Armor used at the table')
    expect(api.post).not.toHaveBeenCalled()
    expect(wrapper.find('footer').exists()).toBe(false)
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(document.activeElement).toBe(wrapper.get('[aria-label="Close attack"]').element)
    await wrapper.get('[aria-label="Close attack"]').trigger('click')
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('surfaces apply errors and retries the same saved roll instead of rerolling', async () => {
    const api = await createDialog()
    await button('Roll attack & damage').trigger('click')
    await flushPromises()
    api.post.mockRejectedValueOnce(new Error('Target changed; resolve a new attack'))
    await button('Apply result').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Target changed')
    expect(button('Apply result').attributes('disabled')).toBeUndefined()
    expect(wrapper.emitted('applied')).toBeUndefined()
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('recovers partial PC persistence failures and retries synchronization using the recorded armor choice', async () => {
    const api = await createDialog()
    await button('Roll attack & damage').trigger('click')
    await flushPromises()
    await field('Player uses armor').setValue(true)
    api.post.mockRejectedValueOnce(Object.assign(new Error('Character sync failed'), { data: { data: { applied: true, attackId: 12 } } }))
    await button('Apply result').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('HP will not be applied again')
    expect(api.get).toHaveBeenCalledWith('/api/combat/attacks/12?sessionId=42')
    expect(wrapper.emitted('close')).toBeUndefined()
    await button('Retry character sync').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenLastCalledWith('/api/combat/attacks/12/apply', { sessionId: 42, useArmor: true })
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('lets an outstanding character sync be retried from reopened history', async () => {
    const api = await createDialog({ record: { ...appliedRecord, pcSyncPending: true } })
    await button('Retry character sync').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/combat/attacks/12/apply', { sessionId: 42, useArmor: true })
  })

  it('asks about armor per hit even when stored player armor counters say none is available', async () => {
    const api = await createDialog()
    const staleCounters = { ...pendingRecord, target: { ...pendingRecord.target, armorSlots: 0, armorSlotsUsed: 3 } }
    api.post.mockResolvedValueOnce(staleCounters)
    await button('Roll attack & damage').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Armor slots are managed at the table')
    await field('Player uses armor').setValue(true)
    expect(wrapper.get('.hp-result').text()).toContain('5')
    await button('Apply result').trigger('click')
    expect(api.post).toHaveBeenLastCalledWith('/api/combat/attacks/12/apply', { sessionId: 42, useArmor: true })
  })

  it('closes on Escape, wraps keyboard focus, and disables unsupported automatic attacks explicitly', async () => {
    const api = await createDialog({ attackerProfile: { ...profile, actions: [] } })
    expect(wrapper.text()).toContain('No structured standard attack')
    expect(button('Roll attack & damage').attributes('disabled')).toBeDefined()
    button('Cancel').element.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(wrapper.get('[aria-label="Close attack"]').element)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(api.post).not.toHaveBeenCalled()
  })
  it('defaults basic attacks to one Fear and gates preparation and application on the current pool', async () => {
    const api = await createDialog({ fear: 0 })
    expect(wrapper.get('.fear-summary').text()).toContain('1 Fear')
    expect(button('Roll attack & damage').attributes('disabled')).toBeDefined()
    await wrapper.setProps({ fear: 1 })
    await button('Roll attack & damage').trigger('click')
    await flushPromises()
    await wrapper.setProps({ fear: 0 })
    expect(button('Apply result').attributes('disabled')).toBeDefined()
    expect(api.post).toHaveBeenCalledTimes(1)
  })
  it('preserves free configured basics and shows recorded Fear without requiring it for sync retries', async () => {
    await createDialog({ fear: 0, attackerProfile: { ...profile, actions: [{ ...profile.actions[0], fearCost: 0 }] } })
    expect(button('Roll attack & damage').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('.fear-summary').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('0 Fear')
    wrapper.unmount()
    const api = await createDialog({ fear: 0, record: { ...appliedRecord, fearCost: 1, fearBefore: 1, fearAfter: 0, pcSyncPending: true } })
    expect(wrapper.get('.fear-summary').text()).toContain('1 Fear')
    await button('Retry character sync').trigger('click')
    expect(api.post).toHaveBeenCalledWith('/api/combat/attacks/12/apply', { sessionId: 42, useArmor: true })
  })
  it('hides zero costs in pending and recorded attacks without changing application', async () => {
    const api = await createDialog()
    api.post.mockResolvedValueOnce({ ...pendingRecord, fearCost: 0 })
    await button('Roll attack & damage').trigger('click')
    await flushPromises()
    expect(wrapper.find('.fear-summary').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('spend 0 Fear')
    await button('Apply result').trigger('click')
    expect(api.post).toHaveBeenLastCalledWith('/api/combat/attacks/12/apply', { sessionId: 42, useArmor: false })
    wrapper.unmount()
    await createDialog({ record: { ...appliedRecord, fearCost: 0, fearBefore: 5, fearAfter: 5 } })
    expect(wrapper.find('.fear-summary').exists()).toBe(false)
    expect(wrapper.find('footer').exists()).toBe(false)
  })
})
