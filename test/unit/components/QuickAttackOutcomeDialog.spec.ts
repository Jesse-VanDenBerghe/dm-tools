// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { CombatAttackRecord } from '~/types/combat'
import { compileComponent } from '../../utils/component'

const attacker = { id: 1, sessionId: 42, name: 'Barnacle', isPlayer: true, currentHp: 6, thresholdMajor: 6, thresholdSevere: 10 }
const target = { id: 2, sessionId: 42, name: 'Outlaw', isPlayer: false, currentHp: 6, evasion: 12, thresholdMajor: 7, thresholdSevere: 15 }
const pending: CombatAttackRecord = {
  id: 12, sessionId: 42, status: 'pending',
  attacker: { ...attacker, evasion: 13, maxStress: 3, currentStress: 0, armorSlots: 3, armorSlotsUsed: 0, conditions: '' },
  target: { ...target, maxStress: 3, currentStress: 0, armorSlots: 0, armorSlotsUsed: 0, conditions: '' },
  actionName: 'Attack',
  attack: { expression: 'Selected outcome', dice: [], modifier: 0, total: 12, critical: false, manual: true },
  damage: { expression: 'major outcome', dice: [], modifier: 0, total: 7, critical: false, manual: true },
  hit: true, sceneSlug: null, createdAt: '2026-10-02T10:00:00Z', appliedAt: null,
  resolution: null, manualOutcomeTier: 'major', after: null, useArmor: false, timelineEventId: null,
}
const applied = { ...pending, status: 'applied' as const, appliedAt: '2026-10-02T10:01:00Z', timelineEventId: 4 }

describe('quick PC attack outcome', () => {
  let wrapper: VueWrapper
  afterEach(() => wrapper?.unmount())

  it('shows threshold-separated damage tiers and applies a chosen result without roll fields', async () => {
    const api = {
      post: vi.fn(async (url: string) => url.endsWith('/apply') ? applied : pending),
    }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, attacker, target },
      global: { stubs: { Teleport: true } },
      attachTo: document.body,
    })

    expect(wrapper.findAll('.threshold-divider').map(item => item.text())).toEqual(['7Major', '15Severe'])
    expect(wrapper.findAll('.severity-choice').map(item => item.text())).toEqual([
      'minor1 HP< 7',
      'major2 HP7–14',
      'severe3 HP≥ 15',
    ])
    expect(wrapper.get('.miss-choice').text()).toContain('Difficulty 12')
    expect(wrapper.find('[aria-label="Block one tier with armor"]').exists()).toBe(false)

    await wrapper.findAll('.severity-choice')[1]!.trigger('click')
    expect(api.post).not.toHaveBeenCalled()
    expect(wrapper.get('.tier-major').attributes('aria-pressed')).toBe('true')
    await wrapper.get('.apply-outcome').trigger('click')
    await flushPromises()

    expect(api.post).toHaveBeenNthCalledWith(1, '/api/combat/attacks', {
      sessionId: 42, attackerId: 1, targetId: 2, outcomeTier: 'major',
    })
    expect(api.post).toHaveBeenNthCalledWith(2, '/api/combat/attacks/12/apply', { sessionId: 42, useArmor: false })
    expect(wrapper.emitted('applied')).toEqual([[applied]])
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('records the visible difficulty choice as a miss with no damage', async () => {
    const api = {
      post: vi.fn(async (url: string) => url.endsWith('/apply') ? applied : { ...pending, hit: false, damage: null, manualOutcomeTier: 'miss' }),
    }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, attacker, target },
      global: { stubs: { Teleport: true } },
    })

    await wrapper.get('.miss-choice').trigger('click')
    expect(api.post).not.toHaveBeenCalled()
    expect(wrapper.get('.miss-choice').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('.apply-outcome').text()).toBe('Record miss')
    await wrapper.get('.apply-outcome').trigger('click')
    await flushPromises()

    expect(api.post).toHaveBeenNthCalledWith(1, '/api/combat/attacks', {
      sessionId: 42, attackerId: 1, targetId: 2, outcomeTier: 'miss',
    })
    expect(wrapper.emitted('applied')).toBeDefined()
  })

  it.each(['minor', 'major', 'severe'])('applies direct %s damage without an attacker or roll inputs', async tier => {
    const api = { post: vi.fn().mockResolvedValue({}) }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, target },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.get('h2').text()).toBe('Outlaw')
    expect(wrapper.find('.miss-choice').exists()).toBe(false)
    expect(wrapper.find('input').exists()).toBe(false)
    await wrapper.get(`.tier-${tier}`).trigger('click')
    expect(api.post).not.toHaveBeenCalled()
    await wrapper.get('.apply-outcome').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/sessions/42/assist', {
      action: 'damage', combatantId: 2, damage: 0, stressDamage: 0, tier, useArmor: false,
    })
    expect(wrapper.emitted('applied')).toEqual([[]])
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('reports what direct damage did, so matching features can be offered', async () => {
    const before = { ...target, maxHp: 6, currentStress: 0, maxStress: 3, conditions: '' }
    const api = { post: vi.fn().mockResolvedValue({ combatant: { ...before, currentHp: 5 } }) }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, target: before },
      global: { stubs: { Teleport: true } },
    })
    await wrapper.get('.tier-minor').trigger('click')
    await wrapper.get('.apply-outcome').trigger('click')
    await flushPromises()
    const [events] = wrapper.emitted('events')![0] as [Array<{ name: string; actorId: number; facts: string[] }>]
    expect(events.map(e => e.name)).toEqual(['damage.dealt', 'hp.marked'])
    expect(events[0]).toMatchObject({ actorId: 2, facts: expect.arrayContaining(['target:adversary', 'event:severity:minor']) })
  })

  it.each([
    { armorSlots: 0, armorSlotsUsed: 0, blocked: true },
    { armorSlots: 3, armorSlotsUsed: 3, blocked: true },
    { armorSlots: 3, armorSlotsUsed: 0, blocked: false },
  ])('offers optional PC armor independently of stored counters %j', async ({ blocked, ...armor }) => {
    const api = { post: vi.fn().mockResolvedValue({}) }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, target: { ...attacker, ...armor } },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.find('.miss-choice').exists()).toBe(false)
    const armorChoice = wrapper.get('.armor-block-choice')
    expect(wrapper.get('.damage-severity-picker').element.compareDocumentPosition(armorChoice.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(armorChoice.text()).toContain('Not blocked')
    await wrapper.get('.tier-severe').trigger('click')
    expect(api.post).not.toHaveBeenCalled()
    await wrapper.get('[aria-label="Block one tier with armor"]').setValue(blocked)
    expect(wrapper.get('.armor-block-choice').classes().includes('blocked')).toBe(blocked)
    expect(wrapper.get('.armor-state').text()).toBe(blocked ? 'Blocked' : 'Not blocked')
    await wrapper.get('.apply-outcome').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/sessions/42/assist', {
      action: 'damage', combatantId: 1, damage: 0, stressDamage: 0, tier: 'severe', useArmor: blocked,
    })
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('allows armor to be toggled off and locks it while damage is applying', async () => {
    let finish!: () => void
    const api = { post: vi.fn(() => new Promise<void>(resolve => { finish = resolve })) }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, target: attacker },
      global: { stubs: { Teleport: true } },
    })
    const checkbox = wrapper.get('[aria-label="Block one tier with armor"]')
    await checkbox.setValue(true)
    await wrapper.get('[aria-label="Block one tier with armor"]').setValue(false)
    expect(wrapper.get('.armor-block-choice').classes()).not.toContain('blocked')
    await wrapper.get('.tier-major').trigger('click')
    expect(api.post).not.toHaveBeenCalled()
    await wrapper.get('.apply-outcome').trigger('click')
    expect(wrapper.get('[aria-label="Block one tier with armor"]').attributes('disabled')).toBeDefined()
    expect(api.post).toHaveBeenCalledWith('/api/sessions/42/assist', expect.objectContaining({ useArmor: false }))
    finish()
    await flushPromises()
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('keeps direct damage open and displays an error when applying fails', async () => {
    const api = { post: vi.fn().mockRejectedValueOnce(new Error('Could not apply damage')).mockResolvedValueOnce({}) }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, target },
      global: { stubs: { Teleport: true } },
    })
    await wrapper.get('.tier-major').trigger('click')
    await wrapper.get('.apply-outcome').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('Could not apply damage')
    expect(wrapper.emitted('close')).toBeUndefined()
    await wrapper.get('.apply-outcome').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('requires an outcome, allows changing it, and cancels without saving', async () => {
    const api = { post: vi.fn() }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, attacker, target },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.get('.apply-outcome').attributes('disabled')).toBeDefined()
    await wrapper.get('.apply-outcome').trigger('click')
    await wrapper.get('.tier-severe').trigger('click')
    await wrapper.get('.miss-choice').trigger('click')
    expect(wrapper.get('.tier-severe').attributes('aria-pressed')).toBe('false')
    await wrapper.get('.tier-minor').trigger('click')
    expect(wrapper.get('.miss-choice').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('.tier-minor').attributes('aria-pressed')).toBe('true')
    await wrapper.get('footer button').trigger('click')
    expect(api.post).not.toHaveBeenCalled()
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('applies the selected damage and armor with Enter, without duplicate repeated submissions', async () => {
    let finish!: () => void
    const api = { post: vi.fn(() => new Promise<void>(resolve => { finish = resolve })) }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, target: attacker },
      global: { stubs: { Teleport: true } },
      attachTo: document.body,
    })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(api.post).not.toHaveBeenCalled()
    await wrapper.get('.tier-major').trigger('click')
    await wrapper.get('[aria-label="Block one tier with armor"]').setValue(true)
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    wrapper.get('[aria-label="Block one tier with armor"]').element.dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/sessions/42/assist', {
      action: 'damage', combatantId: 1, damage: 0, stressDamage: 0, tier: 'major', useArmor: true,
    })
    finish()
    await flushPromises()
    expect(wrapper.emitted('close')).toEqual([[]])
  })

  it('ignores composing and repeated Enter, and removes its shortcut when closed', async () => {
    const api = { post: vi.fn().mockResolvedValue({}) }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, target },
      global: { stubs: { Teleport: true } },
    })
    await wrapper.get('.tier-major').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true }))
    expect(api.post).not.toHaveBeenCalled()
    wrapper.unmount()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(api.post).not.toHaveBeenCalled()
  })

  it('retries applying a saved attack without creating another record', async () => {
    const api = { post: vi.fn().mockResolvedValueOnce(pending).mockRejectedValueOnce(new Error('Apply failed')).mockResolvedValueOnce(applied) }
    wrapper = mount(compileComponent('components/QuickAttackOutcomeDialog.vue', { useApi: () => api }), {
      props: { sessionId: 42, attacker, target },
      global: { stubs: { Teleport: true } },
    })
    await wrapper.get('.tier-major').trigger('click')
    await wrapper.get('.apply-outcome').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('Apply failed')
    expect(wrapper.get('.apply-outcome').text()).toBe('Retry outcome')
    expect(wrapper.get('.tier-major').attributes('disabled')).toBeDefined()
    expect(wrapper.emitted('close')).toBeUndefined()
    await wrapper.get('.apply-outcome').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenCalledTimes(3)
    expect(api.post).toHaveBeenNthCalledWith(3, '/api/combat/attacks/12/apply', { sessionId: 42, useArmor: false })
    expect(wrapper.emitted('applied')).toEqual([[applied]])
    expect(wrapper.emitted('close')).toEqual([[]])
  })
})
