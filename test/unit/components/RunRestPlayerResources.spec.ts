// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

describe('rest without duplicating player resource bookkeeping', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())
  function createDialog() {
    wrapper = mount(compileComponent('components/RunRestDialog.vue', {}), {
      props: {
        visible: true, countdowns: [],
        combatants: [{ id: 1, name: 'Barnacle', isPlayer: true }, { id: 2, name: 'Outlaw', isPlayer: false }],
      },
      global: { stubs: { Teleport: true } },
    })
  }
  it('shows player HP recovery without Stress or armor inputs', () => {
    createDialog()
    expect(wrapper.find('[aria-label="Barnacle HP healed"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="Barnacle Stress cleared"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Barnacle Armor repaired"]').exists()).toBe(false)
    expect(wrapper.findAll('.recovery-row')).toHaveLength(1)
  })
  it('sends only HP recovery and leaves untracked player resources untouched', async () => {
    createDialog()
    await wrapper.get('[aria-label="Barnacle HP healed"]').setValue('2')
    await wrapper.get('.record').trigger('click')
    expect(wrapper.emitted('record')?.[0]).toEqual([{
      kind: 'short', fearGain: 0, moves: '', projectNotes: '', countdownIds: [],
      recoveries: [{ combatantId: 1, hpRecovery: 2 }],
    }])
  })
})
