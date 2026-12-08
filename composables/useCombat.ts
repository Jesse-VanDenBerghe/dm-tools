import type { CombatState, Combatant, SessionMapToken } from '~/server/utils/db'
import type { TokenImage } from '~/server/utils/tableTokens'

export function useCombat(sessionId: number) {
  const api = useApi()
  const state = ref<CombatState | null>(null)
  const combatants = ref<Combatant[]>([])
  const tokenImages = ref<Record<number, TokenImage>>({})
  const mapTokens = ref<SessionMapToken[]>([])
  const mapTokenImages = ref<Record<number, TokenImage>>({})

  async function refresh() {
    const data = await api.get<{
      state: CombatState | null
      combatants: Combatant[]
      tokenImages: typeof tokenImages.value
      mapTokens?: SessionMapToken[]
      mapTokenImages?: Record<number, TokenImage>
    }>(`/api/combat?sessionId=${sessionId}`)
    state.value = data.state
    tokenImages.value = data.tokenImages
    combatants.value = data.combatants
    mapTokens.value = data.mapTokens ?? []
    mapTokenImages.value = data.mapTokenImages ?? {}
  }

  async function startCombat(input: { sceneSlug?: string; endActiveCombat?: boolean } = {}) {
    await api.post('/api/combat', { sessionId, ...input })
    await refresh()
  }

  async function endCombat() {
    await api.del('/api/combat', { sessionId })
    state.value = null
  }

  async function addCombatant(input: { name: string; maxHp: number; currentHp: number; maxStress: number; currentStress: number; armorSlots: number; armorSlotsUsed: number; notes?: string; isPlayer: boolean; evasion?: number; thresholdMajor?: number; thresholdSevere?: number }) {
    const combatant = await api.post<Combatant>('/api/combat/combatants', { sessionId, ...input })
    combatants.value.push(combatant)
    return combatant
  }

  async function addPrepared(referenceId: number) {
    const combatant = await api.post<Combatant>('/api/combat/combatants', { sessionId, referenceId })
    await refresh()
    return combatant
  }

  async function updateCombatant(
    id: number,
    updates: Partial<Pick<Combatant, 'currentHp' | 'currentStress' | 'armorSlotsUsed' | 'conditions' | 'currentHope'>>,
  ) {
    await api.put(`/api/combat/combatants/${id}`, updates)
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

  async function setPosition(id: number, x: number | null, y: number | null) {
    const updated = await api.put<Combatant>(`/api/combat/combatants/${id}/position`, { x, y })
    combatants.value = combatants.value.map(c => c.id === id ? updated : c)
  }

  async function removeCombatant(id: number) {
    await api.del(`/api/combat/combatants/${id}`)
    combatants.value = combatants.value.filter(c => c.id !== id)
  }

  async function addMapToken(input: { entitySlug: string; label?: string }) {
    const res = await api.post<{ token: SessionMapToken; image: TokenImage | null }>('/api/combat/map-tokens', { sessionId, ...input })
    mapTokens.value.push(res.token)
    if (res.image) mapTokenImages.value = { ...mapTokenImages.value, [res.token.id]: res.image }
    return res.token
  }

  async function setMapTokenPosition(id: number, x: number | null, y: number | null) {
    const updated = await api.put<SessionMapToken>(`/api/combat/map-tokens/${id}/position`, { x, y })
    mapTokens.value = mapTokens.value.map(t => t.id === id ? updated : t)
  }

  async function removeMapToken(id: number) {
    await api.del(`/api/combat/map-tokens/${id}`)
    mapTokens.value = mapTokens.value.filter(t => t.id !== id)
    if (id in mapTokenImages.value) {
      const next = { ...mapTokenImages.value }
      delete next[id]
      mapTokenImages.value = next
    }
  }

  return {
    state, combatants, tokenImages, mapTokens, mapTokenImages,
    startCombat, endCombat, addCombatant, addPrepared, updateCombatant, removeCombatant,
    setPosition, updateTokens, ensureState, addMapToken, setMapTokenPosition, removeMapToken, refresh,
  }
}
