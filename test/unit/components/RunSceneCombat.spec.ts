// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, Suspense } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { CombatState } from '~/server/utils/db'
import type { SessionReference } from '~/types/daggerheart'
import type { CombatAttackRecord } from '~/types/combat'
import type { EncounterActionRecord } from '~/types/encounterActions'
import { useCombat } from '~/composables/useCombat'
import { useDaggerheartAssist } from '~/composables/useDaggerheartAssist'
import { compileComponent } from '../../utils/component'

const Tracker = defineComponent({ name: 'RunCombatTracker', props: ['state', 'combatants', 'preparedAdversaries'], emits: ['use-action', 'attack', 'add-prepared', 'add-library', 'damage'], setup: () => () => h('div', 'Combat tracker') })
const SceneView = defineComponent({ name: 'RunSceneView', emits: ['beat-used'], setup: (_, { slots }) => () => h('div', ['Active scene', slots.default?.()]) })
const OutcomeDialog = defineComponent({ name: 'QuickAttackOutcomeDialog', props: ['sessionId', 'attacker', 'target'], emits: ['close', 'applied'], setup: () => () => h('div', 'Damage outcome popup') })
const References = defineComponent({ name: 'EncounterReferenceList', props: ['references', 'fear', 'combatActive'], emits: ['use-action'], setup: () => () => h('div', 'Environment cards') })
const AttackDialog = defineComponent({ name: 'CombatAttackDialog', props: ['attacker', 'target', 'record'], emits: ['close', 'applied', 'use-action'], setup: () => () => h('div', 'Attack popup') })
const DownDialog = defineComponent({ name: 'CombatantDownDialog', props: ['name', 'isPlayer', 'pending'], emits: ['save', 'close'], setup: () => () => h('div', 'Down popup') })
const ActionDialog = defineComponent({ name: 'EncounterActionDialog', props: ['source', 'sourceName', 'action', 'record', 'initialTargetId', 'fear'], emits: ['close', 'applied'], setup: () => () => h('div', 'Action popup') })
const Timeline = defineComponent({ name: 'RunTimeline', props: ['events', 'collapsed'], emits: ['inspect-attack', 'inspect-action', 'toggle'], setup: () => () => h('div', 'Timeline') })
const participant = { id: 1, name: 'Barnacle', isPlayer: true, evasion: 13, thresholdMajor: 6, thresholdSevere: 10, currentHp: 6, currentStress: 0, maxStress: 3, armorSlots: 3, armorSlotsUsed: 0, conditions: '' }
const history: CombatAttackRecord = {
  id: 12, sessionId: 42, status: 'applied', attacker: { ...participant, id: 10, name: 'Raider', isPlayer: false }, target: participant, actionName: 'Claws',
  attack: { expression: 'd20+2', dice: [{ sides: 20, values: [1] }], modifier: 2, total: 3, critical: false, manual: false }, damage: null, hit: false,
  sceneSlug: 'ambush', createdAt: '2026-09-30T12:00:00Z', appliedAt: '2026-09-30T12:01:00Z', resolution: { tier: 'none', hpLoss: 0, stressApplied: 0, stressOverflow: 0, armorUsed: false }, after: participant, useArmor: false, timelineEventId: 34,
}
const actionHistory: EncounterActionRecord = {
  id: 20, sessionId: 42, status: 'applied', source: { kind: 'environment', referenceId: 2 },
  sourceName: 'Frozen trail', action: { id: 'icefall', name: 'Icefall', type: 'action', fearCost: 1, description: 'Ice breaks loose.', trigger: '' },
  target: null, attack: null, damage: null, hit: null, resolution: null, after: null, useArmor: false,
  fearBefore: 5, fearAfter: 4, sceneSlug: 'ambush', createdAt: '2026-09-30T12:00:00Z', appliedAt: '2026-09-30T12:01:00Z', timelineEventId: 36,
}

describe('starting scene combat during Run', () => {
  let wrapper: VueWrapper
  afterEach(() => {
    wrapper?.unmount()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  async function createRun(active = false, environmentReferenceIds = [2], prepared: SessionReference[] = [], includePlayer = false) {
    let serverState: CombatState = { sessionId: 42, active, round: 3, turnIndex: 0, fear: 5, hope: 0 }
    let enemies: Array<{ id: number; name: string; isPlayer: boolean }> = []
    const references = [
      { id: 1, referenceType: 'environment', label: 'Previous scene snapshot', sourceSceneSlug: 'ambush' },
      { id: 2, referenceType: 'environment', label: 'Frozen trail', sourceSceneSlug: 'ambush' },
      { id: 3, referenceType: 'environment', label: 'Another encounter', sourceSceneSlug: 'other' },
      ...prepared,
    ]
    const api = {
      get: vi.fn(async (url: string) => {
        if (url === '/api/combat?sessionId=42') return { state: serverState, combatants: enemies }
        if (url === '/api/combat/profiles?sessionId=42') return []
        if (url === '/api/combat/attacks/12?sessionId=42') return history
        if (url === '/api/combat/actions/20?sessionId=42') return actionHistory
        if (url === '/api/sessions/42/assist') return { references, followUps: [], countdowns: [], watchItems: [] }
        if (url === '/api/vault/adversary/raider') return { data: { name: 'Raider' } }
        if (url === '/api/vault/environment/trail') return { data: { name: 'Frozen trail' } }
        throw new Error(`Unexpected GET: ${url}`)
      }),
      post: vi.fn(async (url: string) => {
        if (url === '/api/combat/ensure') return serverState
        if (url === '/api/sessions/42/assist') return { references: [{ id: 77, referenceType: 'adversary', label: 'Wolf' }, { id: 78, referenceType: 'adversary', label: 'Wolf' }] }
        if (url === '/api/combat/combatants') {
          const enemy = { id: 10 + enemies.length, name: 'Raider', isPlayer: false }
          enemies = [...enemies, enemy]
          return enemy
        }
        if (url !== '/api/combat') throw new Error(`Unexpected POST: ${url}`)
        serverState = { ...serverState, active: true, round: 1, environmentReferenceIds }
        enemies = [{ id: 10, name: 'Raider', isPlayer: false }, { id: 11, name: 'Raider', isPlayer: false }]
        if (includePlayer) enemies.unshift({ id: 1, name: 'Barnacle', isPlayer: true })
        return { state: serverState, combatants: enemies }
      }),
    }
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('useApi', () => api)
    const confirmCombat = vi.fn(() => true)
    const refreshTimeline = vi.fn()
    const refreshBeats = vi.fn()
    const markUsed = vi.fn()
    const addEvent = vi.fn()
    const remind = vi.fn()
    const bindings = {
      useApi: () => api,
      useCombat,
      useDaggerheartAssist,
      confirm: confirmCombat,
      useRoute: () => ({ params: { id: '42' }, fullPath: '/sessions/42/run' }),
      useAsyncData: () => Promise.resolve({ data: ref({ id: 42, phase: 'run', vaultSessionSlug: 'Session 1', runStartedAt: null }) }),
      useSlideOver: () => ({ open: vi.fn() }),
      useTimeline: () => ({ events: ref([]), addEvent, refresh: refreshTimeline }),
      useTimelineToasts: () => ({ remind }),
      useActiveScene: () => ({
        activeSceneSlug: ref('ambush'),
        sceneData: ref({ slug: 'ambush', data: { name: 'Ambush', adversaries: [{ slug: 'raider', count: 2 }], environments: environmentReferenceIds.length ? ['trail'] : [] }, body: '' }),
        linkedEntities: ref([]), refresh: vi.fn(),
      }),
      useBeats: () => ({ beats: ref([]), beatOutcomes: ref({}), sceneOutcomes: ref([]), beatUsage: ref([]), refresh: refreshBeats, markUsed }),
      useSessionFlow: () => ({ blocks: ref([]), refresh: vi.fn() }),
      usePartyRoster: () => ({ pcs: ref([]), refresh: vi.fn() }),
      useTokenImages: () => ({ images: ref({}), refresh: vi.fn() }),
      useEntityTokens: () => ({ tokenFor: () => undefined }),
      useState: () => ref(0),
      sharedReveal: () => ref(null),
      useArtReveal: () => ({ reveal: ref(null), refresh: vi.fn(), show: vi.fn(), hide: vi.fn() }),
      provide: vi.fn(),
    }
    const page = compileComponent('pages/sessions/[id]/run.vue', bindings)
    const panel = compileComponent('components/SceneEncounterPanel.vue', bindings)
    wrapper = mount(defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(page) }) }), {
      global: {
        components: { SceneEncounterPanel: panel },
        stubs: {
          Teleport: true, PhaseNav: true, FearTracker: true, EntitySearch: true,
          RunSceneView: SceneView, RunScenelessView: true, RunCombatTracker: Tracker,
          EncounterReferenceList: References, PrepEncounterPanel: true, RunAssistPanel: true,
          RunTimeline: Timeline, RunStatusStrip: true, RunRestDialog: true,
          CombatAttackDialog: AttackDialog, QuickAttackOutcomeDialog: OutcomeDialog, EncounterActionDialog: ActionDialog,
          CombatantDownDialog: DownDialog,
        },
      },
    })
    await flushPromises()
    api.post.mockClear()
    refreshTimeline.mockClear()
    refreshBeats.mockClear()
    return { api, confirmCombat, refreshTimeline, refreshBeats, markUsed, addEvent, remind, setActive: () => { serverState = { ...serverState, active: true } }, addReference: (reference: SessionReference) => references.push(reference) }
  }

  it('starts the scene encounter, switches to Combat, and shows only this combat’s environments', async () => {
    const { api, confirmCombat, refreshTimeline } = await createRun()
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    expect(confirmCombat).not.toHaveBeenCalled()
    expect(api.post).toHaveBeenCalledWith('/api/combat', { sessionId: 42, sceneSlug: 'ambush', endActiveCombat: false })
    expect(wrapper.get('.tab-btn.active').text()).toBe('Combat')
    expect(wrapper.findComponent(Tracker).props('combatants')).toEqual([
      { id: 10, name: 'Raider', isPlayer: false }, { id: 11, name: 'Raider', isPlayer: false },
    ])
    expect(wrapper.findComponent(References).props('references')).toEqual([
      { id: 2, referenceType: 'environment', label: 'Frozen trail', sourceSceneSlug: 'ambush' },
    ])
    expect(refreshTimeline).toHaveBeenCalledOnce()
  })

  it.each([1, 10])('opens the shared outcome dialog from Damage for combatant %s', async id => {
    const { refreshTimeline } = await createRun(false, [2], [], true)
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    refreshTimeline.mockClear()
    wrapper.findComponent(Tracker).vm.$emit('damage', id)
    await flushPromises()
    const dialog = wrapper.getComponent(OutcomeDialog)
    expect(dialog.props('sessionId')).toBe(42)
    expect(dialog.props('attacker')).toBeUndefined()
    expect(dialog.props('target')).toMatchObject({ id, isPlayer: id === 1 })
    expect(wrapper.findComponent(AttackDialog).exists()).toBe(false)
    dialog.vm.$emit('applied')
    await flushPromises()
    expect(refreshTimeline).toHaveBeenCalledOnce()
    dialog.vm.$emit('close')
    await flushPromises()
    expect(wrapper.findComponent(OutcomeDialog).exists()).toBe(false)
  })

  it('prompts before ending current combat and cancellation leaves the scene and combat untouched', async () => {
    const { api, confirmCombat, refreshTimeline, setActive } = await createRun()
    setActive()
    confirmCombat.mockReturnValue(false)
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    expect(confirmCombat).toHaveBeenCalledWith('End the current combat and start this scene encounter?')
    expect(api.post).not.toHaveBeenCalled()
    expect(refreshTimeline).not.toHaveBeenCalled()
    expect(wrapper.get('.tab-btn.active').text()).toBe('Scene')
    expect(wrapper.get('.start-combat-btn').attributes('disabled')).toBeUndefined()
  })

  it('does not show unrelated roster environments when the scene has none', async () => {
    await createRun(false, [])
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    expect(wrapper.get('.tab-btn.active').text()).toBe('Combat')
    expect(wrapper.find('.combat-environments').exists()).toBe(false)
  })

  it('keeps prepared library cards distinct across combat starts while allowing repeated adds', async () => {
    const reference = (id: number, sourceEntitySlug: string | null = 'raider', maxHp = 6): SessionReference => ({
      id, sessionId: 42, referenceType: 'adversary', label: 'Raider', details: 'Prepared features.',
      maxHp, maxStress: 3, armorSlots: 0, evasion: 10, thresholdMajor: 6, thresholdSevere: 10,
      sourceEntitySlug, sourceSceneSlug: 'ambush', statBlock: null, createdAt: '2026-09-30 12:00:00',
    })
    const { api, addReference } = await createRun(false, [2], [
      reference(4), reference(5), reference(6, 'other-raider'), reference(7, null), reference(8, null),
    ])
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(Tracker).props('preparedAdversaries')).toEqual([
      reference(5), reference(6, 'other-raider'), reference(7, null), reference(8, null),
    ])
    const latest = reference(9, 'raider', 9)
    addReference(latest)
    await wrapper.findAll('.tab-btn')[0].trigger('click')
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    const cards = [latest, reference(6, 'other-raider'), reference(7, null), reference(8, null)]
    expect(wrapper.findComponent(Tracker).props('preparedAdversaries')).toEqual(cards)
    wrapper.findComponent(Tracker).vm.$emit('add-prepared', latest)
    await flushPromises()
    wrapper.findComponent(Tracker).vm.$emit('add-prepared', latest)
    await flushPromises()
    expect(api.post.mock.calls.filter(([url]) => url === '/api/combat/combatants')).toHaveLength(2)
    expect(api.post).toHaveBeenCalledWith('/api/combat/combatants', { sessionId: 42, referenceId: 9 })
    expect(wrapper.findComponent(Tracker).props('combatants')).toHaveLength(4)
    expect(wrapper.findComponent(Tracker).props('preparedAdversaries')).toEqual(cards)
  })

  it('pulls a library adversary into the roster and adds it to combat', async () => {
    const { api } = await createRun()
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    wrapper.findComponent(Tracker).vm.$emit('add-library', { slug: 'wolf', source: 'npc', count: 2 })
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/sessions/42/assist', { action: 'reference-pull', entityType: 'adversary', entitySlug: 'wolf', source: 'npc', count: 2 })
    expect(api.post).toHaveBeenCalledWith('/api/combat/combatants', { sessionId: 42, referenceId: 77 })
    expect(api.post).toHaveBeenCalledWith('/api/combat/combatants', { sessionId: 42, referenceId: 78 })
  })

  it('requests an atomic end-and-start after confirmation and switches to Combat', async () => {
    const { api, confirmCombat } = await createRun(true)
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    expect(confirmCombat).toHaveBeenCalledOnce()
    expect(api.post).toHaveBeenCalledWith('/api/combat', { sessionId: 42, sceneSlug: 'ambush', endActiveCombat: true })
    expect(wrapper.get('.tab-btn.active').text()).toBe('Combat')
  })

  it('shows startup errors without switching tabs or leaving the button disabled', async () => {
    const { api } = await createRun()
    api.post.mockRejectedValueOnce(new Error('The attached adversary is missing'))
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('The attached adversary is missing')
    expect(wrapper.get('.tab-btn.active').text()).toBe('Scene')
    expect(wrapper.get('.start-combat-btn').attributes('disabled')).toBeUndefined()
  })

  it('opens contextual attacks, refreshes applied results, and reopens saved timeline records', async () => {
    const { api, refreshTimeline } = await createRun(false, [2], [], true)
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(Timeline).props('collapsed')).toBe(true)
    wrapper.findComponent(Tracker).vm.$emit('attack', { attackerId: 10, targetId: 1 })
    await flushPromises()
    expect(wrapper.findComponent(AttackDialog).props('attacker').id).toBe(10)
    expect(wrapper.findComponent(AttackDialog).props('target').id).toBe(1)
    refreshTimeline.mockClear()
    wrapper.findComponent(AttackDialog).vm.$emit('applied', history)
    await flushPromises()
    expect(refreshTimeline).toHaveBeenCalledOnce()
    wrapper.findComponent(AttackDialog).vm.$emit('close')
    await flushPromises()
    expect(wrapper.findComponent(AttackDialog).exists()).toBe(false)
    wrapper.findComponent(Timeline).vm.$emit('inspect-attack', 12)
    await flushPromises()
    expect(api.get).toHaveBeenCalledWith('/api/combat/attacks/12?sessionId=42')
    expect(wrapper.findComponent(AttackDialog).props('record')).toEqual(history)
  })
  it('says when an action takes a target down and keeps the flavor in the timeline', async () => {
    const { addEvent } = await createRun(false, [2], [], true)
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    wrapper.findComponent(Tracker).vm.$emit('use-action', 10, actionHistory.action)
    await flushPromises()
    const defeated = { name: 'defeated', actorId: 11, actorIsPlayer: false, sourceId: 10, targetId: 11, facts: [] }
    wrapper.findComponent(ActionDialog).vm.$emit('applied', { ...actionHistory, id: 21, events: [defeated] })
    await flushPromises()
    expect(wrapper.findComponent(DownDialog).exists()).toBe(false) // waits for the action dialog
    wrapper.findComponent(ActionDialog).vm.$emit('close')
    await flushPromises()
    expect(wrapper.findComponent(DownDialog).props()).toMatchObject({ name: 'Raider', isPlayer: false })
    wrapper.findComponent(DownDialog).vm.$emit('save', 'Skewered on the ice')
    await flushPromises()
    expect(addEvent).toHaveBeenCalledWith({ eventType: 'combatant_down', content: 'Raider is down — Skewered on the ice', entityRef: undefined })
    expect(wrapper.findComponent(DownDialog).exists()).toBe(false)
  })

  it('opens adversary and environment actions, refreshes Fear and reopens immutable action history', async () => {
    const { api, refreshTimeline, remind } = await createRun(false, [2], [], true)
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    wrapper.findComponent(Tracker).vm.$emit('use-action', 10, actionHistory.action)
    await flushPromises()
    expect(wrapper.findComponent(ActionDialog).props('source')).toEqual({ kind: 'adversary', combatantId: 10 })
    expect(wrapper.findComponent(ActionDialog).props('sourceName')).toBe('Raider 1')
    wrapper.findComponent(ActionDialog).vm.$emit('close')
    await flushPromises()
    wrapper.findComponent(References).vm.$emit('use-action', { id: 2, label: 'Frozen trail' }, actionHistory.action)
    await flushPromises()
    expect(wrapper.findComponent(ActionDialog).props('source')).toEqual({ kind: 'environment', referenceId: 2 })
    api.get.mockClear()
    refreshTimeline.mockClear()
    wrapper.findComponent(ActionDialog).vm.$emit('applied', { ...actionHistory, reminders: ['She flees to the ledge'] })
    await flushPromises()
    expect(remind).toHaveBeenCalledWith(`reminder:${actionHistory.id}:0`, 'She flees to the ledge', `${actionHistory.sourceName} · ${actionHistory.action.name}`)
    expect(api.get).toHaveBeenCalledWith('/api/combat?sessionId=42')
    expect(refreshTimeline).toHaveBeenCalledOnce()
    wrapper.findComponent(ActionDialog).vm.$emit('close')
    await flushPromises()
    wrapper.findComponent(Timeline).vm.$emit('inspect-action', 20)
    await flushPromises()
    expect(wrapper.findComponent(ActionDialog).props('record')).toEqual(actionHistory)
  })
  it('preserves a dropped target when switching from a basic attack to a configured action', async () => {
    await createRun(false, [2], [], true)
    await wrapper.get('.start-combat-btn').trigger('click')
    await flushPromises()
    wrapper.findComponent(Tracker).vm.$emit('attack', { attackerId: 10, targetId: 1 })
    await flushPromises()
    wrapper.findComponent(AttackDialog).vm.$emit('use-action', actionHistory.action)
    await flushPromises()
    expect(wrapper.findComponent(AttackDialog).exists()).toBe(false)
    expect(wrapper.findComponent(ActionDialog).props('source')).toEqual({ kind: 'adversary', combatantId: 10 })
    expect(wrapper.findComponent(ActionDialog).props('initialTargetId')).toBe(1)
  })
  it('refreshes new timeline entries from other sources and stops polling after leaving Run', async () => {
    vi.useFakeTimers()
    const { refreshTimeline, refreshBeats } = await createRun()
    await vi.advanceTimersByTimeAsync(5000)
    expect(refreshTimeline).toHaveBeenCalledOnce()
    expect(refreshBeats).toHaveBeenCalledOnce()
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(refreshTimeline).toHaveBeenCalledTimes(2)
    expect(refreshBeats).toHaveBeenCalledTimes(2)
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(10000)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(refreshTimeline).toHaveBeenCalledTimes(2)
    expect(refreshBeats).toHaveBeenCalledTimes(2)
  })
  it('surfaces failures while checking for new timeline entries', async () => {
    vi.useFakeTimers()
    const { refreshTimeline } = await createRun()
    refreshTimeline.mockRejectedValueOnce(new Error('Timeline connection failed'))
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.get('[role="alert"]').text()).toContain('Timeline connection failed')
  })

  it('refreshes the API-created beat timeline entry without adding a duplicate', async () => {
    const { markUsed, addEvent, refreshTimeline } = await createRun()
    wrapper.getComponent(SceneView).vm.$emit('beat-used', 12, undefined, 'The guide fled')
    await flushPromises()
    expect(markUsed).toHaveBeenCalledExactlyOnceWith(12, { outcomeId: undefined, customOutcome: 'The guide fled' })
    expect(refreshTimeline).toHaveBeenCalledOnce()
    expect(addEvent).not.toHaveBeenCalled()
  })

  it('surfaces recording failures without adding a timeline entry', async () => {
    const { markUsed, addEvent, refreshTimeline } = await createRun()
    markUsed.mockRejectedValueOnce(new Error('Could not save beat'))
    wrapper.getComponent(SceneView).vm.$emit('beat-used', 12)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not save beat')
    expect(refreshTimeline).not.toHaveBeenCalled()
    expect(addEvent).not.toHaveBeenCalled()
  })

  it('surfaces failures while refreshing Quill beat additions', async () => {
    vi.useFakeTimers()
    const { refreshBeats } = await createRun()
    refreshBeats.mockRejectedValueOnce(new Error('Beat connection failed'))
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.get('[role="alert"]').text()).toContain('Beat connection failed')
  })
})
