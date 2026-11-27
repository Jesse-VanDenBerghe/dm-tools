// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const pc = { id: 1, sessionId: 42, name: 'Barnacle', isPlayer: true, pcSlug: 'barnacle', maxHp: 6, currentHp: 6, maxStress: 3, currentStress: 0, armorSlots: 3, armorSlotsUsed: 0, currentHope: 2, conditions: '', notes: '', evasion: 13, thresholdMajor: 6, thresholdSevere: 10 }
const enemy = { ...pc, id: 2, name: 'Heath-Whelp', isPlayer: false, pcSlug: null, armorSlots: 0, currentHope: 0 }
const sibling = { ...enemy, id: 3 }

describe('combat workbench targeting', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  function createWorkbench() {
    const card = compileComponent('components/CombatantCard.vue', {})
    wrapper = mount(compileComponent('components/RunCombatTracker.vue', { useTokenImages: () => ({ images: ref({}) }) }), {
      props: { state: { sessionId: 42, active: true, round: 1, fear: 5, hope: 0, turnIndex: 0 }, combatants: [pc, enemy, sibling] },
      global: { components: { CombatantCard: card }, stubs: { EncounterStatBlock: true, WikilinkBody: true, AdversaryForm: true, CombatActionList: true } },
    })
  }
  const card = (id: number) => wrapper.get(`[data-combatant-id="${id}"]`)

  it.each([1, 2])('forwards Damage from combatant %s to open the shared dialog', async id => {
    createWorkbench()
    await card(id).get('.damage-btn').trigger('click')
    expect(wrapper.emitted('damage')).toEqual([[id]])
    expect(wrapper.find('.damage-form').exists()).toBe(false)
    expect(wrapper.emitted('attack')).toBeUndefined()
  })

  it('separates party from adversaries, shows readable clone names, and selects references', async () => {
    createWorkbench()
    expect(wrapper.findAll('.roster-column').map(column => column.get('h3').text())).toEqual(['Party', 'Adversaries'])
    expect(card(2).get('.combatant-select').text()).toContain('Heath-Whelp 1')
    expect(card(3).get('.combatant-select').text()).toContain('Heath-Whelp 2')
    await card(1).get('.combatant-select').trigger('click')
    expect(wrapper.get('.reference-heading h2').text()).toBe('Barnacle')
    expect(wrapper.emitted('attack')).toBeUndefined()
  })

  it('manages health, stress and damage from the reference', async () => {
    createWorkbench()
    await card(2).get('.combatant-select').trigger('click')
    await wrapper.get('[aria-label="Decrease Heath-Whelp 1 health"]').trigger('click')
    await wrapper.get('[aria-label="Increase Heath-Whelp 1 stress"]').trigger('click')
    await wrapper.get('.reference-resources .accent-btn').trigger('click')
    expect(wrapper.emitted('update-combatant')).toEqual([[2, { currentHp: 5 }], [2, { currentStress: 1 }]])
    expect(wrapper.emitted('damage')).toEqual([[2]])
    await card(1).get('.combatant-select').trigger('click')
    expect(wrapper.find('[aria-label="Increase Barnacle stress"]').exists()).toBe(false)
  })

  it('toggles and adds conditions from the reference', async () => {
    createWorkbench()
    await card(2).get('.combatant-select').trigger('click')
    await wrapper.findAll('.reference-conditions .condition').find(chip => chip.text() === 'Vulnerable')!.trigger('click')
    await wrapper.get('.reference-conditions input').setValue('Burning')
    await wrapper.get('.reference-conditions form').trigger('submit')
    expect(wrapper.emitted('update-combatant')).toEqual([[2, { conditions: 'Vulnerable' }], [2, { conditions: 'Burning' }]])
  })

  it.each([[1, 2], [2, 1]])('supports click targeting from %s to %s', async (attackerId, targetId) => {
    createWorkbench()
    await card(attackerId).get('.act-against-btn').trigger('click')
    expect(wrapper.get('[role="status"]').text()).toContain('Choose')
    await card(targetId).get('.combatant-select').trigger('click')
    expect(wrapper.emitted('attack')).toEqual([[{ attackerId, targetId }]])
    expect(wrapper.find('.target-instruction').exists()).toBe(false)
  })

  it('does not attack the same side and lets targeting be cancelled', async () => {
    createWorkbench()
    await card(2).get('.act-against-btn').trigger('click')
    await card(3).get('.combatant-select').trigger('click')
    expect(wrapper.emitted('attack')).toBeUndefined()
    await wrapper.get('[aria-label="Cancel targeting"]').trigger('click')
    expect(wrapper.find('.target-instruction').exists()).toBe(false)
  })

  it.each([[1, 2], [2, 1]])('supports dragging attacker %s onto target %s', async (attackerId, targetId) => {
    createWorkbench()
    const dataTransfer = { setData: () => {}, effectAllowed: '', dropEffect: '' }
    await card(attackerId).get('.combatant-select').trigger('dragstart', { dataTransfer })
    await card(targetId).trigger('dragover', { dataTransfer })
    expect(dataTransfer.dropEffect).toBe('link')
    await card(targetId).trigger('drop', { dataTransfer })
    expect(wrapper.emitted('attack')).toEqual([[{ attackerId, targetId }]])
  })

  it('rejects friendly drops and clears targeting when an attacker goes down', async () => {
    createWorkbench()
    const dataTransfer = { setData: () => {}, effectAllowed: '', dropEffect: '' }
    await card(2).get('.combatant-select').trigger('dragstart', { dataTransfer })
    await card(3).trigger('drop', { dataTransfer })
    expect(wrapper.emitted('attack')).toBeUndefined()
    await card(2).get('.combatant-select').trigger('dragend')
    await card(2).get('.act-against-btn').trigger('click')
    await wrapper.setProps({ combatants: [pc, { ...enemy, currentHp: 0 }, sibling] })
    expect(wrapper.find('.target-instruction').exists()).toBe(false)
  })
})
