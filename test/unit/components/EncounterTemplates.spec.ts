// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const Form = compileComponent('components/EncounterTemplateForm.vue', {})
const StatBlock = compileComponent('components/EncounterStatBlock.vue', {})
const ActionEditor = compileComponent('components/EncounterActionEditor.vue', {})
const wrappers: VueWrapper[] = []

function form(props: Record<string, unknown> = {}) {
  const wrapper = mount(Form, {
    props: { entityType: 'adversary', ...props },
    global: { components: { EncounterActionEditor: ActionEditor } },
  })
  wrappers.push(wrapper)
  return wrapper
}

function statBlock(props: Record<string, unknown>) {
  const wrapper = mount(StatBlock, { props })
  wrappers.push(wrapper)
  return wrapper
}

function submitted(wrapper: VueWrapper) {
  return wrapper.emitted('submit')?.at(-1)?.[0] as { data: Record<string, unknown>; body: string } | undefined
}

afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
})

describe('EncounterTemplateForm', () => {
  it.each([0, 1, 12])('saves editable numeric Basic attack Fear cost %s', async cost => {
    const wrapper = form({ initialData: { name: 'Guard', attackFearCost: 3 } })
    expect((wrapper.get('[name="attackFearCost"]').element as HTMLInputElement).value).toBe('3')
    await wrapper.get('[name="attackFearCost"]').setValue(String(cost))
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)?.data.attackFearCost).toBe(cost)
  })

  it.each([-1, 13, 1.5, '', null])('rejects invalid Basic attack Fear cost %s', async cost => {
    const wrapper = form({ initialData: { name: 'Guard', attackFearCost: cost } })
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('.form-error').text()).toContain('Basic attack Fear cost must be an integer from 0 to 12.')
    expect(wrapper.get('[name="attackFearCost"]').attributes('aria-invalid')).toBe('true')
    expect(submitted(wrapper)).toBeUndefined()
  })

  it('creates a full adversary with numeric defaults, without requiring an attack', async () => {
    const wrapper = form({ submitLabel: 'Create adversary' })
    await wrapper.get('[name="name"]').setValue('  Wharf lookout  ')
    await wrapper.get('[name="body"]').setValue('### Signal — Action\nRaise the alarm.')
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)).toEqual({
      data: {
        name: 'Wharf lookout', tier: 1, role: 'standard', difficulty: 10,
        maxHp: 6, maxStress: 3, thresholdMajor: 6, thresholdSevere: 10,
        attackModifier: 0, attackName: '', attackRange: 'melee', attackDamage: '',
        attackDamageType: 'physical', attackFearCost: 1, motivesTactics: '', experiences: '',
        actions: [],
      },
      body: '### Signal — Action\nRaise the alarm.',
    })
    expect(wrapper.get('button[type="submit"]').text()).toBe('Create adversary')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('edits every adversary field and preserves unknown metadata and the original input', async () => {
    const initialData = {
      name: 'Dock guardian', tier: 3, role: 'solo', difficulty: 18,
      maxHp: 12, maxStress: 5, thresholdMajor: 15, thresholdSevere: 25,
      attackModifier: -2, attackName: 'Anchor', attackRange: 'close',
      attackDamage: '2d10+4', attackDamageType: 'magic',
      motivesTactics: 'Guard the pier', experiences: 'Sailor +2',
      tags: ['harbor'], status: 'met', custom: { source: 'homebrew' },
    }
    const wrapper = form({ initialData, initialBody: 'Old feature' })
    expect((wrapper.get('[name="attackModifier"]').element as HTMLInputElement).value).toBe('-2')
    await wrapper.get('[name="name"]').setValue('Veteran guardian')
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)).toEqual({
      data: { ...initialData, name: 'Veteran guardian', attackFearCost: 1, actions: [] },
      body: 'Old feature',
    })
    expect(initialData.name).toBe('Dock guardian')
    expect((wrapper.get('[name="name"]').element as HTMLInputElement).value).toBe('Veteran guardian')
    expect((wrapper.get('[name="body"]').element as HTMLTextAreaElement).value).toBe('Old feature')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toHaveLength(2)
  })

  it('creates and edits environments without emitting adversary defaults', async () => {
    const wrapper = form({
      entityType: 'environment',
      initialData: { name: 'Tidal crossing', tier: 2, difficulty: 0, environmentType: 'traversal', custom: 'keep' },
      initialBody: '### Rising water — Reaction\nThe path narrows.',
    })
    expect(wrapper.find('[name="maxHp"]').exists()).toBe(false)
    await wrapper.get('[name="environmentType"]').setValue('event')
    await wrapper.get('[name="impulses"]').setValue('Separate travelers')
    await wrapper.get('[name="potentialAdversaries"]').setValue('[[dock-guardian]], patrols')
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)).toEqual({
      data: {
        name: 'Tidal crossing', tier: 2, difficulty: 0, environmentType: 'event',
        impulses: 'Separate travelers', potentialAdversaries: '[[dock-guardian]], patrols', custom: 'keep',
        actions: [],
      },
      body: '### Rising water — Reaction\nThe path narrows.',
    })
  })

  it('creates an environment with tier and difficulty defaults', async () => {
    const wrapper = form({ entityType: 'environment' })
    await wrapper.get('[name="name"]').setValue('Fog bank')
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)).toEqual({
      data: {
        name: 'Fog bank', tier: 1, difficulty: 10, environmentType: 'traversal',
        impulses: '', potentialAdversaries: '',
        actions: [],
      },
      body: '',
    })
  })

  it('shows accessible validation for blank name, tier bounds, and invalid integer stats', async () => {
    const wrapper = form()
    await wrapper.get('[name="name"]').setValue('   ')
    await wrapper.get('[name="tier"]').setValue('5')
    await wrapper.get('[name="difficulty"]').setValue('-1')
    await wrapper.get('[name="maxHp"]').setValue('1.5')
    await wrapper.get('[name="maxStress"]').setValue('')
    await wrapper.get('[name="attackModifier"]').setValue('0.5')
    await wrapper.get('form').trigger('submit')
    const alert = wrapper.get('[role="alert"]').text()
    expect(alert).toContain('Enter a name.')
    expect(alert).toContain('Tier must be an integer from 1 to 4.')
    expect(alert).toContain('Difficulty must be a nonnegative integer.')
    expect(alert).toContain('HP must be a nonnegative integer.')
    expect(alert).toContain('Stress must be a nonnegative integer.')
    expect(alert).toContain('Attack modifier must be a signed integer.')
    expect(wrapper.get('[name="maxHp"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[name="maxHp"]').attributes('aria-describedby')).toBeTruthy()
    expect(submitted(wrapper)).toBeUndefined()
  })

  it.each([
    ['tier', '0', 'Tier must be an integer from 1 to 4.'],
    ['tier', '1.5', 'Tier must be an integer from 1 to 4.'],
    ['thresholdMajor', '-1', 'Major threshold must be a nonnegative integer.'],
    ['thresholdSevere', '2.5', 'Severe threshold must be a nonnegative integer.'],
  ])('rejects invalid %s value %s', async (key, value, message) => {
    const wrapper = form({ initialData: { name: 'Lookout' } })
    await wrapper.get(`[name="${key}"]`).setValue(value)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toContain(message)
    expect(submitted(wrapper)).toBeUndefined()
  })

  it('rejects reversed thresholds then accepts equal zero thresholds and a negative modifier', async () => {
    const wrapper = form({ initialData: { name: 'Lookout' } })
    await wrapper.get('[name="thresholdMajor"]').setValue('12')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toContain('Severe threshold must be at least the major threshold.')
    expect(submitted(wrapper)).toBeUndefined()
    for (const key of ['difficulty', 'maxHp', 'maxStress', 'thresholdMajor', 'thresholdSevere']) {
      await wrapper.get(`[name="${key}"]`).setValue('0')
    }
    await wrapper.get('[name="attackModifier"]').setValue('-3')
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)?.data).toMatchObject({
      difficulty: 0, maxHp: 0, maxStress: 0, thresholdMajor: 0, thresholdSevere: 0, attackModifier: -3,
    })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('disables all controls while saving and retains inputs after saving ends', async () => {
    const wrapper = form({ initialData: { name: 'Lookout' } })
    await wrapper.setProps({ saving: true })
    for (const field of wrapper.findAll('input, select, textarea, button')) {
      const control = field.element as HTMLInputElement
      expect(control.disabled || control.closest('fieldset')?.disabled).toBe(true)
    }
    await wrapper.get('form').trigger('submit')
    await wrapper.get('button.cancel').trigger('click')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.emitted('cancel')).toBeUndefined()
    await wrapper.setProps({ saving: false })
    expect((wrapper.get('[name="name"]').element as HTMLInputElement).value).toBe('Lookout')
    await wrapper.get('button.cancel').trigger('click')
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  it.each(['adversary', 'environment'])('saves structured %s actions without changing legacy prose or metadata', async entityType => {
    const action = { id: 'stable-reaction', name: 'Rising tide', type: 'reaction', fearCost: 0, trigger: 'After crossing', description: 'Flood the pier.' }
    const initialData = { name: 'Pier', actions: [action], custom: 'keep', attackName: 'Anchor', attackDamage: '1d6' }
    const wrapper = form({ entityType, initialData, initialBody: '### Tide — Reaction\nLegacy markdown.' })
    await wrapper.get('[name="action-0-description"]').setValue('Flood the lower pier.')
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)?.data.actions).toEqual([{ ...action, description: 'Flood the lower pier.' }])
    expect(submitted(wrapper)?.data.custom).toBe('keep')
    expect(submitted(wrapper)?.data.attackDamage).toBe('1d6')
    expect(submitted(wrapper)?.body).toBe('### Tide — Reaction\nLegacy markdown.')
    expect(initialData.actions).toEqual([action])
  })

  it('blocks saving malformed stored actions instead of replacing them with an empty list', async () => {
    const wrapper = form({ initialData: { name: 'Pier', actions: 'not an array' } })
    expect(wrapper.get('[role="alert"]').text()).toContain('Stored actions are malformed')
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)).toBeUndefined()
  })
})

describe('EncounterStatBlock', () => {
  it('shows the saved Basic attack cost, defaults missing cost to 1, and reports malformed costs', async () => {
    const wrapper = statBlock({ entityType: 'adversary', data: { name: 'Guard' } })
    expect(wrapper.get('.attack .fear-cost').text()).toBe('1 Fear')
    await wrapper.setProps({ data: { name: 'Guard', attackFearCost: 0 } })
    expect(wrapper.find('.attack .fear-cost').exists()).toBe(false)
    await wrapper.setProps({ data: { name: 'Guard', attackFearCost: 12 } })
    expect(wrapper.get('.attack .fear-cost').text()).toBe('12 Fear')
    await wrapper.setProps({ data: { name: 'Guard', attackFearCost: null } })
    expect(wrapper.get('.attack [role="alert"]').text()).toContain('integer from 0 to 12')
  })
  it('can hide readonly structured actions for interactive combat views without hiding basic stats', async () => {
    const wrapper = statBlock({
      entityType: 'adversary', showActions: false,
      data: { name: 'Pier guard', actions: [{ id: 'alarm', name: 'Alarm', type: 'action', fearCost: 1, trigger: '', description: 'Call guards.' }] },
    })
    expect(wrapper.find('.structured-actions').exists()).toBe(false)
    expect(wrapper.text()).toContain('Basic attack')
    await wrapper.setProps({ data: { name: 'Pier guard', actions: 'malformed' } })
    expect(wrapper.find('.action-error').exists()).toBe(false)
  })

  it.each(['adversary', 'environment'])('shows typed %s actions, Fear chips, triggers and attack parameters', entityType => {
    const wrapper = statBlock({
      entityType, compact: true,
      data: { name: 'Pier', actions: [
        { id: 'strike', name: 'Anchor sweep', type: 'attack', fearCost: 2, modifier: -2, damage: '2d6+3', damageType: 'physical', range: 'close', trigger: 'When surrounded', description: 'Sweep the pier.\nPush targets back.' },
        { id: 'tide', name: 'Rising tide', type: 'reaction', fearCost: 0, trigger: 'On a miss', description: 'Flood the dock.' },
        { id: 'watched', name: 'Watchful', type: 'passive', fearCost: 1, trigger: '', description: 'Always alert.' },
      ] },
    })
    for (const text of ['Anchor sweep', '2 Fear', '-2', '2d6+3', 'physical', 'close', 'When surrounded', 'Sweep the pier.', 'reaction', 'Reference only', '1 Fear · no spending']) expect(wrapper.text()).toContain(text)
    expect(wrapper.get('[data-action-id="tide"]').find('.fear-cost').exists()).toBe(false)
    expect(wrapper.findAll('[data-action-id]')).toHaveLength(3)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('reports malformed actions without inventing features from prose', async () => {
    const wrapper = statBlock({ entityType: 'environment', data: { name: 'Pier', actions: [{ name: 'Broken' }] } })
    expect(wrapper.get('[role="alert"]').text()).toContain('Structured actions unavailable')
    expect(wrapper.find('[data-action-id]').exists()).toBe(false)
    await wrapper.setProps({ data: { name: 'Pier', body: '### Spend Fear — Action\nFlood the dock.' } })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.find('.structured-actions').exists()).toBe(false)
  })

  it('displays all adversary stats, zero values, attack, and text cues in compact mode', () => {
    const wrapper = statBlock({
      entityType: 'adversary', compact: true,
      data: {
        name: 'Wharf lookout', tier: 1, role: 'ranged', difficulty: 0,
        maxHp: 0, maxStress: 0, thresholdMajor: 0, thresholdSevere: 0,
        attackModifier: 0, attackName: 'Flare', attackRange: 'far',
        attackDamage: '1d6', attackDamageType: 'magic',
        motivesTactics: 'Keep watch', experiences: 'Spotter +2',
        body: 'This body must not be rendered',
      },
    })
    expect(wrapper.classes()).toContain('compact')
    for (const key of ['difficulty', 'maxHp', 'maxStress', 'thresholdMajor', 'thresholdSevere']) {
      expect(wrapper.get(`[data-stat="${key}"] dd`).text()).toBe('0')
    }
    for (const value of ['Wharf lookout', 'ranged', '+0', 'Flare', 'far', '1d6', 'magic', 'Keep watch', 'Spotter +2']) {
      expect(wrapper.text()).toContain(value)
    }
    expect(wrapper.text()).not.toContain('This body must not be rendered')
  })

  it('does not invent optional stats and displays signed attack modifiers', async () => {
    const wrapper = statBlock({ entityType: 'adversary', data: { name: 'Lookout', attackModifier: -3 } })
    expect(wrapper.get('[data-stat="maxHp"] dd').text()).toBe('—')
    expect(wrapper.text()).toContain('-3')
    await wrapper.setProps({ data: { name: 'Lookout', attackModifier: 2 } })
    expect(wrapper.text()).toContain('+2')
  })

  it('renders environment information without adversary combat sections', () => {
    const wrapper = statBlock({
      entityType: 'environment',
      data: {
        name: 'Tidal crossing', tier: 4, environmentType: 'traversal', difficulty: 0,
        impulses: 'Split the group', potentialAdversaries: 'Patrols, [[dock-guardian]]',
      },
    })
    expect(wrapper.get('h3').text()).toBe('Tidal crossing')
    expect(wrapper.get('[data-stat="difficulty"] dd').text()).toBe('0')
    expect(wrapper.text()).toContain('traversal')
    expect(wrapper.text()).toContain('Split the group')
    expect(wrapper.text()).toContain('Patrols, [[dock-guardian]]')
    expect(wrapper.find('[data-stat="maxHp"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Basic attack')
  })
})
