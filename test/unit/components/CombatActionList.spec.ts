// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import type { EncounterAction } from '~/types/encounterActions'
import { compileComponent } from '../../utils/component'

const action: EncounterAction = { id: 'rally', name: 'Rally', type: 'action', fearCost: 1, trigger: '', description: 'Bring an ally into the spotlight.' }

describe('combat action cards', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())
  function createList(actions: unknown, fear = 3) {
    wrapper = mount(compileComponent('components/CombatActionList.vue', {}), {
      props: { data: { actions }, fear },
      global: { stubs: { WikilinkBody: true } },
    })
  }

  it('shows named action costs and triggers and emits the canonical chosen action', async () => {
    createList([{ ...action, type: 'reaction', trigger: 'An ally is hit' }])
    expect(wrapper.text()).toContain('1 Fear')
    expect(wrapper.text()).toContain('When: An ally is hit')
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('use')).toEqual([[{ ...action, type: 'reaction', trigger: 'An ally is hit' }]])
  })

  it('blocks unaffordable actions, allows free actions, and never activates passives', async () => {
    createList([action, { ...action, id: 'free', fearCost: 0 }, { ...action, id: 'passive', type: 'passive' }], 0)
    expect(wrapper.findAll('button')).toHaveLength(2)
    expect(wrapper.findAll('button')[0].attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('button')[1].attributes('disabled')).toBeUndefined()
    expect(wrapper.findAll('article')[1].find('.fear-cost').exists()).toBe(false)
    expect(wrapper.findAll('article')[2].find('button').exists()).toBe(false)
    expect(wrapper.findAll('article')[2].find('.fear-cost').exists()).toBe(false)
    await wrapper.findAll('button')[1].trigger('click')
    expect(wrapper.emitted('use')?.[0]?.[0]).toMatchObject({ id: 'free', fearCost: 0 })
    await wrapper.setProps({ disabled: true })
    expect(wrapper.findAll('button').every(button => button.attributes('disabled') !== undefined)).toBe(true)
  })

  it('shows invalid action data explicitly instead of silently hiding it', () => {
    createList([{ ...action, fearCost: -1 }])
    expect(wrapper.get('[role="alert"]').text()).toContain('fearCost')
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('defaults absent Fear cost to one and handles legacy templates without action lists', async () => {
    const { fearCost, ...legacy } = action
    createList([legacy])
    expect(wrapper.get('.fear-cost').text()).toBe('1 Fear')
    await wrapper.setProps({ data: {} })
    expect(wrapper.find('.combat-action-list').exists()).toBe(false)
  })

  it('makes structured adversary actions usable from the workbench reference', async () => {
    const enemy = { id: 2, sessionId: 42, name: 'Outlaw', isPlayer: false, pcSlug: null, maxHp: 6, currentHp: 6, maxStress: 3, currentStress: 0, armorSlots: 0, armorSlotsUsed: 0, currentHope: 0, conditions: '', notes: '', evasion: 13, thresholdMajor: 6, thresholdSevere: 10 }
    const list = compileComponent('components/CombatActionList.vue', {})
    wrapper = mount(compileComponent('components/RunCombatTracker.vue', { useTokenImages: () => ({ images: ref({}) }) }), {
      props: {
        state: { sessionId: 42, active: true, round: 1, fear: 3, hope: 0, turnIndex: 0 },
        combatants: [enemy], profiles: [{ combatantId: 2, actions: [], features: '', statBlock: { actions: [action] } }],
      },
      global: { components: { CombatActionList: list }, stubs: { CombatantCard: true, EncounterStatBlock: true, WikilinkBody: true, AdversaryForm: true } },
    })
    await wrapper.get('.combat-action button').trigger('click')
    expect(wrapper.emitted('use-action')).toEqual([[2, action]])
    await wrapper.setProps({ combatants: [{ ...enemy, currentHp: 0 }] })
    expect(wrapper.get('.combat-action button').attributes('disabled')).toBeDefined()
  })

  it('makes environment actions usable from the expanded encounter card only in combat', async () => {
    const reference = { id: 8, sessionId: 42, referenceType: 'environment', label: 'Raging river', details: '', maxHp: 0, maxStress: 0, armorSlots: 0, evasion: 10, thresholdMajor: 0, thresholdSevere: 0, sourceEntitySlug: 'river', sourceSceneSlug: 'ambush', statBlock: { actions: [action] }, createdAt: '2026-09-30' }
    wrapper = mount(compileComponent('components/EncounterReferenceList.vue', {}), {
      props: { references: [reference], fear: 3, combatActive: true },
      global: { components: { CombatActionList: compileComponent('components/CombatActionList.vue', {}) }, stubs: { EncounterStatBlock: true, WikilinkBody: true } },
    })
    await wrapper.get('.combat-action button').trigger('click')
    expect(wrapper.emitted('use-action')).toEqual([[reference, action]])
    await wrapper.setProps({ combatActive: false })
    expect(wrapper.find('.combat-action-list').exists()).toBe(false)
  })

  it('exposes additional actions in the contextual attack popup without rolling the basic attack', async () => {
    const enemy = { id: 2, sessionId: 42, name: 'Outlaw', isPlayer: false, pcSlug: null, maxHp: 6, currentHp: 6, maxStress: 3, currentStress: 0, armorSlots: 0, armorSlotsUsed: 0, currentHope: 0, conditions: '', notes: '', evasion: 13, thresholdMajor: 6, thresholdSevere: 10 }
    wrapper = mount(compileComponent('components/CombatAttackDialog.vue', { useApi: () => ({}) }), {
      props: { sessionId: 42, attacker: enemy, target: { ...enemy, id: 1, isPlayer: true }, fear: 3, attackerProfile: { combatantId: 2, actions: [], features: '', statBlock: { actions: [action] } } },
      global: { components: { CombatActionList: compileComponent('components/CombatActionList.vue', {}), ChoiceChips: compileComponent('components/ChoiceChips.vue', {}) }, stubs: { Teleport: true, WikilinkBody: true } },
    })
    await wrapper.get('.combat-action button').trigger('click')
    expect(wrapper.emitted('use-action')).toEqual([[action]])
    expect(wrapper.emitted('applied')).toBeUndefined()
  })
})
