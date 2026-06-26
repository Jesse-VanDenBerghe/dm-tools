import type { CombatState, Combatant } from '~/server/utils/db'

export function useCombat(sessionId: number) {
  const api = useApi()
  const state = ref<CombatState | null>(null)
  const combatants = ref<Combatant[]>([])

  async function refresh() {
    const data = await api.get<{ state: CombatState | null; combatants: Combatant[] }>(`/api/combat?sessionId=${sessionId}`)
    state.value = data.state
    combatants.value = data.combatants
  }

  async function startCombat(addTimelineEvent: (input: { eventType: string; content: string }) => Promise<unknown>) {
    const data = await api.post<{ state: CombatState; combatants: Combatant[] }>('/api/combat', { sessionId })
    state.value = data.state
    combatants.value = data.combatants
    await addTimelineEvent({ eventType: 'combat_started', content: 'Combat started' })
  }

  async function endCombat(addTimelineEvent: (input: { eventType: string; content: string }) => Promise<unknown>) {
    await api.del('/api/combat', { sessionId })
    const roundCount = state.value?.round ?? 0
    state.value = null
    await addTimelineEvent({ eventType: 'combat_ended', content: `Combat ended after ${roundCount} rounds` })
  }

  async function advanceTurn() {
    await api.post<void>('/api/combat/turn', { sessionId })
    await refresh()
  }

  async function addCombatant(input: { name: string; initiative: number; maxHp: number; currentHp: number; isPlayer: boolean }) {
    const combatant = await api.post<Combatant>('/api/combat/combatants', { sessionId, ...input })
    combatants.value.push(combatant)
    combatants.value.sort((a, b) => b.initiative - a.initiative)
    return combatant
  }

  async function updateCombatant(
    id: number,
    updates: Partial<Pick<Combatant, 'currentHp' | 'conditions' | 'initiative'>>,
    addTimelineEvent?: (input: { eventType: string; content: string; entityRef?: string }) => Promise<unknown>,
  ) {
    const combatant = combatants.value.find(c => c.id === id)
    await api.put(`/api/combat/combatants/${id}`, updates)

    if (combatant && updates.currentHp !== undefined && updates.currentHp <= 0 && combatant.currentHp > 0 && addTimelineEvent) {
      await addTimelineEvent({ eventType: 'combatant_down', content: `${combatant.name} -- Down (0 HP)` })
    }

    await refresh()
  }

  async function removeCombatant(id: number) {
    await api.del(`/api/combat/combatants/${id}`)
    combatants.value = combatants.value.filter(c => c.id !== id)
  }

  async function ensureState(sid: number) {
    state.value = await api.post<CombatState>('/api/combat/ensure', { sessionId: sid })
  }

  async function updateTokens(updates: { fear?: number; hope?: number; round?: number }) {
    const updated = await api.post<CombatState>('/api/combat/tokens', { sessionId, ...updates })
    state.value = updated
  }

  return { state, combatants, startCombat, endCombat, advanceTurn, addCombatant, updateCombatant, removeCombatant, refresh, ensureState, updateTokens }
}
