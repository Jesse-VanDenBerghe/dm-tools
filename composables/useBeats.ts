import type { SceneBeat, SceneBeatOutcome, SceneOutcome, SessionBeatUsage } from '~/server/utils/db'

export function useBeats(sceneSlug: Ref<string> | string, sessionId?: number) {
  const api = useApi()
  const slug = computed(() => unref(sceneSlug))

  const beats = ref<SceneBeat[]>([])
  const beatOutcomes = ref<Record<number, SceneBeatOutcome[]>>({})
  const sceneOutcomes = ref<SceneOutcome[]>([])
  const beatUsage = ref<SessionBeatUsage[]>([])

  async function refresh() {
    const s = slug.value
    if (!s) return

    beats.value = await api.get<SceneBeat[]>(`/api/scenes/${s}/beats`)
    sceneOutcomes.value = await api.get<SceneOutcome[]>(`/api/scenes/${s}/outcomes`)

    const outcomeMap: Record<number, SceneBeatOutcome[]> = {}
    await Promise.all(
      beats.value.map(async (beat) => {
        outcomeMap[beat.id] = await api.get<SceneBeatOutcome[]>(`/api/scenes/${s}/beats/${beat.id}/outcomes`)
      })
    )
    beatOutcomes.value = outcomeMap

    if (sessionId) {
      beatUsage.value = await api.get<SessionBeatUsage[]>(`/api/sessions/${sessionId}/beat-usage`)
    }
  }

  async function createBeat(input: { description: string; anchorHeader: string | null; sortOrder: number }) {
    const beat = await api.post<SceneBeat>(`/api/scenes/${slug.value}/beats`, input)
    beats.value.push(beat)
    return beat
  }

  async function updateBeat(id: number, updates: Record<string, unknown>) {
    await api.put(`/api/scenes/${slug.value}/beats/${id}`, updates)
    await refresh()
  }

  async function deleteBeat(id: number) {
    await api.del(`/api/scenes/${slug.value}/beats/${id}`)
    beats.value = beats.value.filter(b => b.id !== id)
    delete beatOutcomes.value[id]
  }

  async function createBeatOutcome(beatId: number, input: { description: string; sortOrder: number }) {
    const outcome = await api.post<SceneBeatOutcome>(`/api/scenes/${slug.value}/beats/${beatId}/outcomes`, input)
    if (!beatOutcomes.value[beatId]) beatOutcomes.value[beatId] = []
    beatOutcomes.value[beatId].push(outcome)
    return outcome
  }

  async function updateBeatOutcome(beatId: number, outcomeId: number, updates: Record<string, unknown>) {
    await api.put(`/api/scenes/${slug.value}/beats/${beatId}/outcomes/${outcomeId}`, updates)
    await refresh()
  }

  async function deleteBeatOutcome(beatId: number, outcomeId: number) {
    await api.del(`/api/scenes/${slug.value}/beats/${beatId}/outcomes/${outcomeId}`)
    if (beatOutcomes.value[beatId]) {
      beatOutcomes.value[beatId] = beatOutcomes.value[beatId].filter(o => o.id !== outcomeId)
    }
  }

  async function createSceneOutcome(input: { title: string; description?: string; sortOrder: number }) {
    const outcome = await api.post<SceneOutcome>(`/api/scenes/${slug.value}/outcomes`, input)
    sceneOutcomes.value.push(outcome)
    return outcome
  }

  async function updateSceneOutcome(id: number, updates: Record<string, unknown>) {
    await api.put(`/api/scenes/${slug.value}/outcomes/${id}`, updates)
    await refresh()
  }

  async function deleteSceneOutcome(id: number) {
    await api.del(`/api/scenes/${slug.value}/outcomes/${id}`)
    sceneOutcomes.value = sceneOutcomes.value.filter(o => o.id !== id)
  }

  async function markUsed(beatId: number, input?: { outcomeId?: number; customOutcome?: string }) {
    if (!sessionId) return
    const usage = await api.post<SessionBeatUsage>(`/api/sessions/${sessionId}/beat-usage`, { beatId, ...input })
    const existing = beatUsage.value.findIndex(u => u.beatId === beatId)
    if (existing >= 0) {
      beatUsage.value[existing] = usage
    } else {
      beatUsage.value.push(usage)
    }
    return usage
  }

  async function unmarkUsed(beatId: number) {
    if (!sessionId) return
    await api.del(`/api/sessions/${sessionId}/beat-usage/${beatId}`)
    beatUsage.value = beatUsage.value.filter(u => u.beatId !== beatId)
  }

  function isUsed(beatId: number): boolean {
    return beatUsage.value.some(u => u.beatId === beatId)
  }

  function getUsage(beatId: number): SessionBeatUsage | undefined {
    return beatUsage.value.find(u => u.beatId === beatId)
  }

  return {
    beats, beatOutcomes, sceneOutcomes, beatUsage,
    createBeat, updateBeat, deleteBeat,
    createBeatOutcome, updateBeatOutcome, deleteBeatOutcome,
    createSceneOutcome, updateSceneOutcome, deleteSceneOutcome,
    markUsed, unmarkUsed, isUsed, getUsage,
    refresh,
  }
}
