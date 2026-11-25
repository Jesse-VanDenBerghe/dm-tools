// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import type { Combatant } from '~/server/utils/db'
import { compileComponent } from '../../utils/component'

const Card = compileComponent('components/CombatantCard.vue', {})
const fixture: Combatant = {
  id: 7, sessionId: 42, name: 'Raider', maxHp: 6, currentHp: 4,
  maxStress: 5, currentStress: 2, armorSlots: 3, armorSlotsUsed: 0,
  conditions: '', notes: 'Raw metadata must not appear', isPlayer: false,
  evasion: 12, thresholdMajor: 8, thresholdSevere: 16,
  pcSlug: null, sourceSlug: null, currentHope: 3, mapX: null, mapY: null,
}

describe('CombatantCard', () => {
  let wrapper: VueWrapper
  function create(overrides: Partial<Combatant> = {}, flags = {}) {
    wrapper = mount(Card, { props: { combatant: { ...fixture, ...overrides }, label: 'Raider 2', ...flags } })
    return wrapper
  }
  function control(label: string) {
    return wrapper.get(`[aria-label="${label}"]`)
  }
  function lastUpdate() {
    return wrapper.emitted('update')?.at(-1)
  }
  afterEach(() => wrapper?.unmount())

  it.each([
    [10, 10, 100, 'healthy'],
    [5, 10, 50, 'healthy'],
    [4, 10, 40, 'wounded'],
    [2, 8, 25, 'wounded'],
    [1, 8, 12.5, 'critical'],
    [0, 8, 0, 'critical'],
    [-2, 8, 0, 'critical'],
    [12, 8, 100, 'healthy'],
    [4, 0, 0, 'critical'],
    [4, -3, 0, 'critical'],
  ] as const)('shows clamped health %i/%i as %s%% with %s tone and valid accessible values', (currentHp, maxHp, percent, tone) => {
    create({ currentHp, maxHp })
    const bar = wrapper.get('[role="progressbar"]')
    expect(bar.attributes('aria-label')).toBe('Raider 2 health')
    expect(bar.classes()).toContain(tone)
    expect(wrapper.get('.health-bar-fill').attributes('style')).toContain(`width: ${percent}%`)
    const max = Math.max(0, maxHp)
    const current = Math.max(0, Math.min(max, currentHp))
    expect(bar.attributes('aria-valuemin')).toBe('0')
    expect(bar.attributes('aria-valuemax')).toBe(String(max || 1))
    expect(bar.attributes('aria-valuenow')).toBe(String(current))
    expect(bar.attributes('aria-valuetext')).toBe(`${current} of ${max} HP`)
    expect(wrapper.get('.health-row strong').text()).toBe(`${currentHp} / ${maxHp}`)
  })

  it('updates player health visually and allows dragging from the health bar', async () => {
    create({ isPlayer: true, currentHp: 3, maxHp: 6 })
    expect(wrapper.get('.health-bar-fill').attributes('style')).toContain('width: 50%')
    await wrapper.setProps({ combatant: { ...fixture, isPlayer: true, currentHp: 1 } })
    expect(wrapper.get('.health-bar').classes()).toContain('critical')
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('1')
    await wrapper.get('.health-bar-fill').trigger('dragstart')
    expect(wrapper.emitted('drag-start')).toHaveLength(1)
    await wrapper.get('.health-bar-fill').trigger('dragend')
    expect(wrapper.emitted('drag-end')).toEqual([[]])
  })

  it('shows disambiguated name and exposes selection and act-against without owning attacks', async () => {
    create({}, { selected: true, targetable: true })
    expect(wrapper.attributes('data-combatant-id')).toBe('7')
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['combatant-card', 'selected', 'targetable']))
    expect(wrapper.get('.combatant-select').text()).toBe('Raider 2')
    expect(wrapper.get('.combatant-select').attributes('aria-label')).toBe('Choose Raider 2 as target')
    expect(wrapper.get('.combatant-select').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.target-hint').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(fixture.notes)
    await wrapper.get('.combatant-select').trigger('click')
    await wrapper.get('.act-against-btn').trigger('click')
    expect(wrapper.emitted('select')).toEqual([[]])
    expect(wrapper.emitted('act-against')).toEqual([[]])
  })

  it('forwards original drag events and DataTransfer without preventing target drops', async () => {
    create()
    const dataTransfer = new DataTransfer()
    dataTransfer.setData('text/plain', '7')
    const start = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer })
    // Happy DOM does not populate DragEvent.dataTransfer from its constructor.
    Object.defineProperty(start, 'dataTransfer', { value: dataTransfer })
    wrapper.get('.combatant-select').element.dispatchEvent(start)
    expect(wrapper.emitted('drag-start')).toHaveLength(1)
    expect(wrapper.emitted('drag-start')?.[0]?.[0]).toBe(start)
    expect((wrapper.emitted('drag-start')?.[0]?.[0] as DragEvent).dataTransfer).toBe(dataTransfer)
    const over = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer })
    const drop = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer })
    Object.defineProperty(over, 'dataTransfer', { value: dataTransfer })
    Object.defineProperty(drop, 'dataTransfer', { value: dataTransfer })
    wrapper.element.dispatchEvent(over)
    wrapper.element.dispatchEvent(drop)
    expect(wrapper.emitted('drag-over')?.[0]?.[0]).toBe(over)
    expect(wrapper.emitted('drop')?.[0]?.[0]).toBe(drop)
    expect(over.defaultPrevented).toBe(false)
    expect(drop.defaultPrevented).toBe(false)
    await wrapper.get('.combatant-select').trigger('dragend')
    expect(wrapper.emitted('drag-end')).toEqual([[]])
  })

  it('drags the whole card and noninteractive areas with exactly one event per gesture', async () => {
    create()
    expect(wrapper.attributes('draggable')).toBe('true')
    expect(wrapper.get('.combatant-select').attributes('draggable')).toBeUndefined()
    for (const area of [wrapper.element, wrapper.get('.health-row strong').element]) {
      const start = new DragEvent('dragstart', { bubbles: true, cancelable: true })
      area.dispatchEvent(start)
      expect(start.defaultPrevented).toBe(false)
      expect(wrapper.emitted('drag-start')?.at(-1)).toEqual([start])
      await wrapper.vm.$nextTick()
      expect(wrapper.classes()).toContain('dragging')
      area.dispatchEvent(new DragEvent('dragend', { bubbles: true }))
      await wrapper.vm.$nextTick()
      expect(wrapper.classes()).not.toContain('dragging')
    }
    expect(wrapper.emitted('drag-start')).toHaveLength(2)
    expect(wrapper.emitted('drag-end')).toEqual([[], []])
  })

  it('prevents drag gestures from resource, menu, armor and damage controls', async () => {
    create()
    await wrapper.get('.damage-btn').trigger('click')
    for (const element of wrapper.findAll('button:not(.combatant-select), input, select')) {
      const event = new DragEvent('dragstart', { bubbles: true, cancelable: true })
      element.element.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
      element.element.dispatchEvent(new DragEvent('dragend', { bubbles: true }))
    }
    expect(wrapper.emitted('drag-start')).toBeUndefined()
    expect(wrapper.emitted('drag-end')).toBeUndefined()
    await control('Increase health').trigger('click')
    expect(lastUpdate()).toEqual([7, { currentHp: 5 }])
    await control('Manage Raider 2').trigger('click')
    expect(wrapper.find('.menu-dropdown').exists()).toBe(true)
  })

  it('blocks ancestor dragstart after pressing a control, then allows dragging from the name', async () => {
    create()
    await control('Increase health').trigger('pointerdown')
    const blocked = new DragEvent('dragstart', { bubbles: true, cancelable: true })
    wrapper.element.dispatchEvent(blocked)
    expect(blocked.defaultPrevented).toBe(true)
    expect(wrapper.emitted('drag-start')).toBeUndefined()
    await wrapper.get('.combatant-select').trigger('pointerdown')
    const allowed = new DragEvent('dragstart', { bubbles: true, cancelable: true })
    wrapper.element.dispatchEvent(allowed)
    expect(allowed.defaultPrevented).toBe(false)
    expect(wrapper.emitted('drag-start')).toEqual([[allowed]])
  })

  it.each(['textarea', 'a', 'summary'])('prevents native drags from %s elements and nested children', tag => {
    create()
    const element = document.createElement(tag)
    const child = document.createElement('span')
    element.appendChild(child)
    wrapper.element.appendChild(element)
    const event = new DragEvent('dragstart', { bubbles: true, cancelable: true })
    child.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(wrapper.emitted('drag-start')).toBeUndefined()
  })

  it('disables initiating actions and drags while down, without disabling direct damage', async () => {
    create({ currentHp: 0 }, { targeting: true })
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['down', 'targeting']))
    expect(wrapper.attributes('draggable')).toBe('false')
    expect(wrapper.get('.act-against-btn').attributes('disabled')).toBeDefined()
    await wrapper.get('.combatant-select').trigger('dragstart')
    const rootDrag = new DragEvent('dragstart', { bubbles: true, cancelable: true })
    wrapper.element.dispatchEvent(rootDrag)
    expect(rootDrag.defaultPrevented).toBe(true)
    await wrapper.trigger('dragend')
    expect(wrapper.emitted('drag-end')).toBeUndefined()
    await wrapper.get('.act-against-btn').trigger('click')
    expect(wrapper.emitted('drag-start')).toBeUndefined()
    expect(wrapper.emitted('act-against')).toBeUndefined()
    await wrapper.get('.damage-btn').trigger('click')
    expect(wrapper.emitted('damage')).toEqual([[7]])
    expect(wrapper.find('.damage-form').exists()).toBe(false)
  })

  it('clamps adversary health and stress at both bounds', async () => {
    create({ currentHp: 0, currentStress: 0 })
    for (const [label, field] of [['health', 'currentHp'], ['stress', 'currentStress']] as const) {
      await control(`Decrease ${label}`).trigger('click')
      expect(lastUpdate()).toEqual([7, { [field]: 0 }])
      await control(`Increase ${label}`).trigger('click')
      expect(lastUpdate()).toEqual([7, { [field]: 1 }])
    }
    await wrapper.setProps({ combatant: { ...fixture, currentHp: 6, currentStress: 5 } })
    for (const [label, field, max] of [['health', 'currentHp', 6], ['stress', 'currentStress', 5]] as const) {
      await control(`Increase ${label}`).trigger('click')
      expect(lastUpdate()).toEqual([7, { [field]: max }])
      await control(`Decrease ${label}`).trigger('click')
      expect(lastUpdate()).toEqual([7, { [field]: max - 1 }])
    }
  })

  it('hides player Hope, Stress and armor bookkeeping without changing recorded fields', async () => {
    create({ isPlayer: true, currentStress: 5, currentHope: 6, armorSlotsUsed: 3 })
    const original = { ...(wrapper.props('combatant') as Combatant) }
    expect(wrapper.find('.stress-row').exists()).toBe(false)
    expect(wrapper.find('.hope-row').exists()).toBe(false)
    expect(wrapper.find('.armor-row').exists()).toBe(false)
    expect(wrapper.find('.secondary-resources').exists()).toBe(false)
    expect(wrapper.text()).not.toMatch(/Hope|Stress|Armor/)
    await control('Manage Raider 2').trigger('click')
    expect(wrapper.findAll('button').some(button => button.text() === 'Reset armor')).toBe(false)
    await wrapper.get('.card-menu').trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('.menu-dropdown').exists()).toBe(false)
    await control('Increase health').trigger('click')
    expect(wrapper.emitted('update')).toEqual([[7, { currentHp: 5 }]])
    await wrapper.setProps({ combatant: { ...original, currentHp: 6 } })
    await control('Increase health').trigger('click')
    expect(lastUpdate()).toEqual([7, { currentHp: 6 }])
    await wrapper.setProps({ combatant: { ...original, currentHp: 0 } })
    await control('Decrease health').trigger('click')
    expect(lastUpdate()).toEqual([7, { currentHp: 0 }])
    expect(wrapper.props('combatant')).toMatchObject({ currentHope: 6, currentStress: 5, armorSlotsUsed: 3 })
  })

  it.each([true, false])('requests the shared damage dialog for isPlayer=%s without an inline form', async isPlayer => {
    create({ isPlayer })
    await wrapper.get('.damage-btn').trigger('click')
    expect(wrapper.emitted('damage')).toEqual([[7]])
    expect(wrapper.find('.damage-form').exists()).toBe(false)
    expect(wrapper.emitted('update')).toBeUndefined()
  })

  it('edits standard and arbitrary conditions and removes clickable status tags', async () => {
    create({ conditions: ' Hidden, Poisoned ' })
    await control('Remove Poisoned condition').trigger('click')
    expect(lastUpdate()).toEqual([7, { conditions: 'Hidden' }])
    await control('Manage Raider 2').trigger('click')
    await wrapper.get('.menu-dropdown button').trigger('click')
    expect(lastUpdate()).toEqual([7, { conditions: 'Poisoned' }])
    await control('Manage Raider 2').trigger('click')
    const vulnerable = wrapper.findAll('.menu-dropdown button').find(button => button.text() === 'Add Vulnerable')!
    await vulnerable.trigger('click')
    expect(lastUpdate()).toEqual([7, { conditions: 'Hidden,Poisoned,Vulnerable' }])
    await control('Manage Raider 2').trigger('click')
    await control('Other condition').setValue('  On fire  ')
    await wrapper.get('.custom-condition').trigger('submit')
    expect(lastUpdate()).toEqual([7, { conditions: 'Hidden,Poisoned,On fire' }])
    await control('Manage Raider 2').trigger('click')
    const count = wrapper.emitted('update')!.length
    await control('Other condition').setValue('Hidden')
    await wrapper.get('.custom-condition').trigger('submit')
    expect(wrapper.emitted('update')).toHaveLength(count)
  })

  it('marks, clears and resets armor, and removes only adversaries via the menu', async () => {
    create()
    await control('Mark armor slot 1').trigger('click')
    expect(lastUpdate()).toEqual([7, { armorSlotsUsed: 1 }])
    await wrapper.setProps({ combatant: { ...fixture, armorSlotsUsed: 1 } })
    await control('Clear armor slot 1').trigger('click')
    expect(lastUpdate()).toEqual([7, { armorSlotsUsed: 0 }])
    await control('Manage Raider 2').trigger('click')
    await wrapper.findAll('.menu-dropdown button').find(button => button.text() === 'Reset armor')!.trigger('click')
    expect(lastUpdate()).toEqual([7, { armorSlotsUsed: 0 }])
    await control('Manage Raider 2').trigger('click')
    await wrapper.get('.remove-btn').trigger('click')
    expect(wrapper.emitted('remove')).toEqual([[7]])
    await wrapper.setProps({ combatant: { ...fixture, isPlayer: true } })
    await control('Manage Raider 2').trigger('click')
    expect(wrapper.find('.remove-btn').exists()).toBe(false)
  })

  it('guards risk-it-all even on form submit, then captures trimmed outcome, scar and retirement', async () => {
    create({ isPlayer: true, currentHp: 0 })
    await control('Death move').setValue('risk_it_all')
    await control('Death outcome').setValue('   ')
    expect(wrapper.get('.death-flow button').attributes('disabled')).toBeDefined()
    await wrapper.get('.death-flow').trigger('submit')
    expect(wrapper.emitted('death-move')).toBeUndefined()
    await control('Death outcome').setValue('  Hope 8, Fear 5  ')
    await control('Scar or consequence').setValue('  Lost an eye  ')
    await control('Retired').setValue(true)
    await wrapper.get('.death-flow').trigger('submit')
    expect(wrapper.emitted('death-move')).toEqual([[7, 'risk_it_all', 'Hope 8, Fear 5', 'Lost an eye', true]])
  })

  it.each(['avoid_death', 'blaze_of_glory'])('allows %s without a rolled outcome', async move => {
    create({ isPlayer: true, currentHp: 0 })
    await control('Death move').setValue(move)
    await wrapper.get('.death-flow').trigger('submit')
    expect(wrapper.emitted('death-move')).toEqual([[7, move, '', '', false]])
  })
})
