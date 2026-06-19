interface VaultScene {
  data: Record<string, unknown>
  body: string
  slug: string
}

interface ResolvedEntity {
  data: Record<string, unknown>
  slug: string
  type: string
}

export function useActiveScene(sessionId: number) {
  const api = useApi()
  const activeSceneSlug = ref<string | null>(null)
  const sceneData = ref<VaultScene | null>(null)
  const linkedEntities = ref<ResolvedEntity[]>([])

  async function refresh() {
    const session = await api.get<{ activeSceneSlug: string | null }>(`/api/sessions/${sessionId}`)
    activeSceneSlug.value = session.activeSceneSlug ?? null
    if (activeSceneSlug.value) {
      await loadSceneData(activeSceneSlug.value)
    } else {
      sceneData.value = null
      linkedEntities.value = []
    }
  }

  async function loadSceneData(slug: string) {
    try {
      sceneData.value = await api.get<VaultScene>(`/api/vault/scene/${slug}`)
      await resolveEntities()
    } catch {
      sceneData.value = null
      linkedEntities.value = []
    }
  }

  async function resolveEntities() {
    if (!sceneData.value?.body) {
      linkedEntities.value = []
      return
    }

    const matches = sceneData.value.body.match(/\[\[([^\]]+)\]\]/g)
    if (!matches) {
      linkedEntities.value = []
      return
    }

    const unique = [...new Set(matches.map(m => {
      const inner = m.replace(/^\[\[|\]\]$/g, '')
      const pipeIndex = inner.indexOf('|')
      return pipeIndex >= 0 ? inner.slice(0, pipeIndex) : inner
    }))]

    const resolved = await Promise.all(
      unique.map(name =>
        api.get<{ entityType: string; slug: string }>(`/api/vault/resolve/${encodeURIComponent(name)}`).catch(() => null)
      )
    )

    const validResolved = resolved.filter((r): r is { entityType: string; slug: string } => r !== null)

    const entityResults = await Promise.all(
      validResolved.map(({ entityType, slug }) =>
        api.get<{ data: Record<string, unknown>; slug: string; entityType: string }>(
          `/api/vault/${entityType}/${slug}`
        ).catch(() => null)
      )
    )

    linkedEntities.value = entityResults
      .filter((r): r is { data: Record<string, unknown>; slug: string; entityType: string } => r !== null)
      .map(r => ({ data: r.data, slug: r.slug, type: r.entityType }))
  }

  async function activateScene(
    sceneSlug: string,
    sceneName: string,
    addTimelineEvent: (input: { eventType: string; content: string }) => void,
  ) {
    const result = await api.post<{ activeSceneSlug: string; timelineEvent: unknown }>(
      `/api/sessions/${sessionId}/activate-scene`,
      { sceneSlug, sceneName }
    )
    activeSceneSlug.value = result.activeSceneSlug
    await loadSceneData(sceneSlug)
  }

  async function deactivateScene(
    outcome: string,
    sceneName: string,
    addTimelineEvent: (input: { eventType: string; content: string }) => void,
  ) {
    const result = await api.post<{ activeSceneSlug: null; timelineEvent: unknown }>(
      `/api/sessions/${sessionId}/deactivate-scene`,
      { outcome, sceneName }
    )
    activeSceneSlug.value = null
    sceneData.value = null
    linkedEntities.value = []
  }

  return { activeSceneSlug, sceneData, linkedEntities, activateScene, deactivateScene, refresh }
}
