// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'
import type { EncounterAction } from '~/types/encounterActions'
import { nextTick } from 'vue'

const Editor = compileComponent('components/EncounterActionEditor.vue', {})
const wrappers: VueWrapper[] = []
const action = { id: 'stable', name: 'Tide', type: 'reaction', fearCost: 1, trigger: 'On a miss', description: 'Flood the dock.' }
function editor(modelValue?: unknown) {
  const wrapper = mount(Editor, { props: { modelValue } })
  wrappers.push(wrapper)
  return wrapper
}
function validate(wrapper: VueWrapper) {
  return (wrapper.vm as unknown as { validate: () => EncounterAction[] | null }).validate()
}
afterEach(() => wrappers.splice(0).forEach(wrapper => wrapper.unmount()))

describe('EncounterActionEditor', () => {
  it('adds multiple entries with default Fear 1, stable distinct IDs, and removes only the selected entry', async () => {
    const wrapper = editor()
    await wrapper.get('button.add').trigger('click')
    await wrapper.get('[name="action-0-name"]').setValue('Alarm')
    expect(validate(wrapper)?.[0]).toMatchObject({ name: 'Alarm', type: 'action', fearCost: 1, trigger: '', description: '' })
    const id = validate(wrapper)![0]!.id
    await wrapper.get('button.add').trigger('click')
    await wrapper.get('[name="action-1-name"]').setValue('Retreat')
    expect(validate(wrapper)![0]!.id).toBe(id)
    expect(validate(wrapper)![1]!.id).not.toBe(id)
    await wrapper.findAll('button.remove')[1]!.trigger('click')
    expect(validate(wrapper)).toHaveLength(1)
    expect(validate(wrapper)![0]!.id).toBe(id)
  })

  it('edits a zero-cost reaction without mutating initial data', async () => {
    const wrapper = editor([action])
    await wrapper.get('[name="action-0-fearCost"]').setValue('0')
    await wrapper.get('[name="action-0-trigger"]').setValue('When the tide rises')
    expect(validate(wrapper)).toEqual([{ ...action, fearCost: 0, trigger: 'When the tide rises' }])
    expect(action.fearCost).toBe(1)
    expect(wrapper.find('.attack-fields').exists()).toBe(false)
  })

  it('keeps passives reference-only with editable cost and attack parameters only for attacks', async () => {
    const wrapper = editor([action])
    await wrapper.get('[name="action-0-type"]').setValue('passive')
    expect(wrapper.text()).toContain('Passive — reference only. No Fear is spent.')
    expect(validate(wrapper)?.[0]).toMatchObject({ type: 'passive', fearCost: 1 })
    expect(wrapper.find('.attack-fields').exists()).toBe(false)
    await wrapper.get('[name="action-0-type"]').setValue('attack')
    expect(wrapper.find('.attack-fields').exists()).toBe(true)
    await wrapper.get('[name="action-0-damage"]').setValue('2d6+3')
    await wrapper.get('[name="action-0-modifier"]').setValue('-2')
    expect(validate(wrapper)?.[0]).toMatchObject({ id: 'stable', type: 'attack', modifier: -2, damage: '2d6+3', damageType: 'physical', range: 'melee' })
  })

  it.each([-1, 13, 1.5, ''])('rejects Fear cost %s', async cost => {
    const wrapper = editor([action])
    await wrapper.get('[name="action-0-fearCost"]').setValue(String(cost))
    expect(validate(wrapper)).toBeNull()
    await nextTick()
    expect(wrapper.get('[role="alert"]').text()).toContain('Fear cost must be an integer from 0 to 12.')
  })

  it.each(['2d0', '101d6', '1d1001', 'two dice', '1d6/2', ''])('rejects unsupported damage %s', async damage => {
    const wrapper = editor([{ ...action, type: 'attack', modifier: 0, damage, damageType: 'physical', range: 'melee' }])
    expect(validate(wrapper)).toBeNull()
    expect(wrapper.get('[role="alert"]').text()).toContain('Enter valid damage dice')
  })

  it('shows invalid stored fields and duplicate IDs rather than silently repairing them', () => {
    const wrapper = editor([
      { ...action, name: '', type: 'unknown' },
      { ...action, type: 'attack', modifier: 0.5, damage: '1d6', damageType: 'fire', range: 42 },
    ])
    expect(validate(wrapper)).toBeNull()
    const alert = wrapper.get('[role="alert"]').text()
    for (const message of ['Enter a name', 'Choose attack', 'ID must be present and unique', 'signed integer', 'physical or magic', 'range must be text']) expect(alert).toContain(message)
  })

  it('shows malformed numeric data instead of coercing it, while missing saved cost defaults to 1', () => {
    const malformed = editor([{ ...action, fearCost: '0' }])
    expect(validate(malformed)).toBeNull()
    expect(malformed.get('[role="alert"]').text()).toContain('Fear cost must be an integer')
    const { fearCost: _cost, ...withoutCost } = action
    expect(validate(editor([withoutCost]))?.[0]?.fearCost).toBe(1)
  })
})
