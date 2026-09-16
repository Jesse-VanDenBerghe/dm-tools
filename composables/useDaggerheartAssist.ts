import type {
  DaggerheartAssistState,
  DeathMoveType,
  FollowUpStatus,
  SessionReferenceType,
  SpotlightActorType,
  WatchItemKind,
} from '~/types/daggerheart'

export function useDaggerheartAssist(sessionId: number) {
  const api = useApi()
  const state = ref<DaggerheartAssistState>({
    followUps: [],
    countdowns: [],
    watchItems: [],
    spotlight: [],
    references: [],
  })
  const handoffMode = ref(false)

  async function refresh(handoff = handoffMode.value) {
    handoffMode.value = handoff
    state.value = await api.get<DaggerheartAssistState>(
      `/api/sessions/${sessionId}/assist${handoff ? '?handoff=1' : ''}`,
    )
  }

  async function act<T = unknown>(action: string, payload: Record<string, unknown> = {}) {
    const result = await api.post<T>(`/api/sessions/${sessionId}/assist`, { action, ...payload })
    await refresh()
    return result
  }

  return {
    state,
    refresh,
    act,
    setFollowUpStatus: (followUpId: number, status: FollowUpStatus, extra: Record<string, unknown> = {}) =>
      act('follow-up-status', { followUpId, status, ...extra }),
    createCountdown: (input: { label: string; type: string; scope: string; current?: number; max: number; createFollowUp?: boolean }) =>
      act('countdown-create', input),
    tickCountdown: (countdownId: number, amount = 1) => act('countdown-tick', { countdownId, amount }),
    resetCountdown: (countdownId: number) => act('countdown-reset', { countdownId }),
    deleteCountdown: (countdownId: number) => act('countdown-delete', { countdownId }),
    selectSpotlight: (actorType: SpotlightActorType, actorName: string, actorRef?: string) =>
      act('spotlight', { actorType, actorName, actorRef }),
    createWatchItem: (kind: WatchItemKind, label: string, extra: Record<string, unknown> = {}) =>
      act('watch-create', { kind, label, ...extra }),
    resolveWatchItem: (watchItemId: number) => act('watch-resolve', { watchItemId }),
    createReference: (referenceType: SessionReferenceType, label: string, details?: string) =>
      act('reference-create', { referenceType, label, details }),
    deleteReference: (referenceId: number) => act('reference-delete', { referenceId }),
    recordGmMove: (trigger: string, move: string) => act('gm-move', { trigger, move }),
    applyDamage: (combatantId: number, damage: number, stressDamage: number, useArmor: boolean) =>
      act('damage', { combatantId, damage, stressDamage, useArmor }),
    recordDeathMove: (combatantId: number, move: DeathMoveType, outcome?: string, scar?: string, retired?: boolean) =>
      act('death-move', { combatantId, move, outcome, scar, retired }),
    recordRest: (input: Record<string, unknown>) => act('rest', input),
  }
}
