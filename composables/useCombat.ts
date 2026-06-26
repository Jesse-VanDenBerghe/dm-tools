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
    const round = state.value?.round ?? 0
    const fear = state.value?.fear ?? 0
    const hope = state.value?.hope ?? 0
    state.value = null
    await addTimelineEvent({ eventType: 'combat_ended', content: `Combat ended (Round ${round}, Fear: ${fear}, Hope: ${hope})` })
  }

  async function addCombatant(input: { name: string; maxHp: number; currentHp: number; maxStress: number; currentStress: number; armorSlots: number; armorSlotsUsed: number; isPlayer: boolean; evasion?: number; thresholdMajor?: number; thresholdSevere?: number }) {
    const combatant = await api.post<Combatant>('/api/combat/combatants', { sessionId, ...input })
    combatants.value.push(combatant)
    return combatant
  }

  async function updateCombatant(
    id: number,
    updates: Partial<Pick<Combatant, 'currentHp' | 'currentStress' | 'armorSlotsUsed' | 'conditions'>>,
    addTimelineEvent?: (input: { eventType: string; content: string; entityRef?: string }) => Promise<unknown>,
  ) {
    const combatant = combatants.value.find(c => c.id === id)
    await api.put(`/api/combat/combatants/${id}`, updates)

    if (combatant && addTimelineEvent) {
      if (updates.currentHp !== undefined && updates.currentHp <= 0 && combatant.currentHp > 0) {
        await addTimelineEvent({ eventType: 'combatant_down', content: `${combatant.name} -- Down (0 HP)` })
      }
      if (updates.currentStress !== undefined && combatant.maxStress > 0 && updates.currentStress >= combatant.maxStress && combatant.currentStress < combatant.maxStress) {
        await addTimelineEvent({ eventType: 'combatant_down', content: `${combatant.name} -- Overwhelmed (max stress)` })
      }
    }

    await refresh()
  }

  async function updateTokens(updates: { fear?: number; hope?: number; round?: number }) {
    const result = await api.post<CombatState>('/api/combat/tokens', { sessionId, ...updates })
    state.value = result
  }

  async function ensureState() {
    const result = await api.post<CombatState>('/api/combat/ensure', { sessionId })
    state.value = result
  }

  async function removeCombatant(id: number) {
    await api.del(`/api/combat/combatants/${id}`)
    combatants.value = combatants.value.filter(c => c.id !== id)
  }

  return { state, combatants, startCombat, endCombat, addCombatant, updateCombatant, removeCombatant, updateTokens, ensureState, refresh }
}
