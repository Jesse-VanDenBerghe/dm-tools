<script setup lang="ts">
import type { Session, SessionRecap } from '~/server/utils/db'
import type { VaultScene, ResolvedEntity } from '~/types/entities'
import { ENTITY_TYPE_ICONS } from '~/types/entities'

const route = useRoute()
const api = useApi()
const { open: openSlideOver } = useSlideOver()
const { onDataChanged } = useAiChat()
const sessionId = Number(route.params.id)

// ---- Types ----
interface Thread {
  id: number
  title: string
  priority: string
  status: string
}

interface SuggestionsData {
  fromThreads: Array<{ thread: { id: number; title: string }; scenes: string[] }>
  fromPrevious: string[]
}

// ---- Initial data (SSR-compatible) ----
const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`),
)

// ---- Session flow (source of truth for scenes) ----
const sessionFlow = useSessionFlow(sessionId)
provide('sessionFlow', sessionFlow)
const { blocks: flowBlocks, refresh: refreshFlow } = sessionFlow

const flowSceneSlugs = computed(() =>
  flowBlocks.value.filter(b => b.sceneSlug).map(b => b.sceneSlug!),
)

const flowAsSessionScenes = computed(() =>
  flowBlocks.value
    .filter(b => b.sceneSlug)
    .map(b => ({ sceneSlug: b.sceneSlug!, role: b.blockType === 'backup' ? 'backup' : 'target' })),
)

// ---- Reactive state ----
const sceneDataMap = ref<Record<string, VaultScene>>({})
const threads = ref<Thread[]>([])
const threadSceneMap = ref<Record<number, string[]>>({})
const suggestions = ref<SuggestionsData | null>(null)
const resolvedEntities = ref<ResolvedEntity[]>([])
const lastFinished = ref<{ session: Session; recap: SessionRecap } | null>(null)
const loading = ref(true)


async function loadAll() {
  loading.value = true
  try {
    const [, threadsRes, suggestionsRes, lastFinishedRes] = await Promise.all([
      refreshFlow(),
      api.get<Thread[]>('/api/threads?status=active'),
      api.get<SuggestionsData>(`/api/sessions/${sessionId}/suggestions`).catch(() => null),
      api.get<{ session: Session; recap: SessionRecap } | null>('/api/sessions/last-finished').catch(() => null),
    ])

    lastFinished.value = lastFinishedRes ?? null

    threads.value = threadsRes ?? []
    suggestions.value = suggestionsRes

    // Fetch vault scene data for flow block scenes
    const uniqueSlugs = [...new Set(flowSceneSlugs.value)]
    const sceneDataResults = await Promise.all(
      uniqueSlugs.map(slug =>
        api.get<VaultScene>(`/api/vault/scene/${slug}`).catch(() => null),
      ),
    )
    const newMap: Record<string, VaultScene> = {}
    sceneDataResults.forEach((res, i) => {
      if (res) newMap[uniqueSlugs[i]] = res
    })
    sceneDataMap.value = newMap

    // Fetch thread -> scene slug links (parallel)
    const threadLinkResults = await Promise.all(
      threads.value.map(t =>
        api.get<string[]>(`/api/threads/${t.id}/scenes`).catch(() => [] as string[]),
      ),
    )
    const newThreadMap: Record<number, string[]> = {}
    threads.value.forEach((t, i) => {
      newThreadMap[t.id] = threadLinkResults[i] ?? []
    })
    threadSceneMap.value = newThreadMap

    // Resolve linked entities from target scenes
    await resolveLinkedEntities()
  } finally {
    loading.value = false
  }
}

async function resolveLinkedEntities() {
  const targetSlugs = flowBlocks.value
    .filter(b => b.blockType === 'scene' && b.sceneSlug)
    .map(b => b.sceneSlug!)

  const allLinked = new Set<string>()
  for (const slug of targetSlugs) {
    const sceneData = sceneDataMap.value[slug]
    if (!sceneData?.body) continue
    const matches = sceneData.body.match(/\[\[([^\]]+)\]\]/g)
    if (!matches) continue
    for (const m of matches) {
      allLinked.add(m.replace(/^\[\[|\]\]$/g, ''))
    }
  }

  if (allLinked.size === 0) {
    resolvedEntities.value = []
    return
  }

  // Resolve slug -> { entityType, slug }, then fetch full entity data
  const resolved = await Promise.all(
    [...allLinked].map(name =>
      api.get<{ entityType: string; slug: string }>(`/api/vault/resolve/${encodeURIComponent(name)}`).catch(() => null),
    ),
  )

  const validResolved = resolved.filter((r): r is { entityType: string; slug: string } => r !== null)

  const entityResults = await Promise.all(
    validResolved.map(({ entityType, slug }) =>
      api.get<{ data: Record<string, unknown>; slug: string; entityType: string }>(
        `/api/vault/${entityType}/${slug}`,
      ).catch(() => null),
    ),
  )

  resolvedEntities.value = entityResults
    .filter((r): r is { data: Record<string, unknown>; slug: string; entityType: string } => r !== null)
    .map(r => ({ data: r.data, slug: r.slug, type: r.entityType }))
}

// Load on mount + refresh after AI proposal applied
onMounted(() => loadAll())
onDataChanged(() => loadAll())

// Re-resolve entities when flow blocks change
watch(() => flowBlocks.value.map(b => ({ sceneSlug: b.sceneSlug, blockType: b.blockType })), async (newBlocks) => {
  const uniqueSlugs = [...new Set(newBlocks.flatMap(b => b.sceneSlug ? [b.sceneSlug] : []))]
  const missing = uniqueSlugs.filter(s => !sceneDataMap.value[s])
  if (missing.length) {
    const results = await Promise.all(
      missing.map(slug => api.get<VaultScene>(`/api/vault/scene/${slug}`).catch(() => null)),
    )
    const updated = { ...sceneDataMap.value }
    results.forEach((res, i) => { if (res) updated[missing[i]] = res })
    sceneDataMap.value = updated
  }
  await resolveLinkedEntities()
}, { deep: true })

// ---- Computed ----
const sceneNames = computed(() => {
  const map: Record<string, string> = {}
  for (const [slug, data] of Object.entries(sceneDataMap.value)) {
    map[slug] = String(data.data.name ?? slug)
  }
  return map
})

// Group resolved entities by type
const entitiesByType = computed(() => {
  const grouped: Record<string, ResolvedEntity[]> = {}
  for (const entity of resolvedEntities.value) {
    const type = entity.type ?? 'unknown'
    if (!grouped[type]) grouped[type] = []
    grouped[type].push(entity)
  }
  return grouped
})

const suggestionsFromThreadsCount = computed(
  () => suggestions.value?.fromThreads?.reduce((n, e) => n + e.scenes.length, 0) ?? 0,
)
const suggestionsFromPreviousCount = computed(
  () => suggestions.value?.fromPrevious?.length ?? 0,
)

// ---- Actions ----
async function createThread() {
  const title = window.prompt('Thread title:')
  if (!title?.trim()) return
  await api.post('/api/threads', { title: title.trim() })
  await loadAll()
}

function createSceneForThread(threadId: number) {
  navigateTo(`/world/scene/new?threadId=${threadId}`)
}
</script>

<template>
  <div class="prep-layout">
    <!-- Main content -->
    <div class="prep-main">
      <Teleport to="#page-title">
        <div class="topbar-left">
          <PhaseNav :session-id="sessionId" :current-phase="String(session?.phase ?? 'prep')" />
        </div>
        <div class="topbar-center">
          <span class="topbar-eyebrow">Session</span>
          <h1 class="topbar-h1">{{ session?.vaultSessionSlug ?? 'Untitled' }}</h1>
        </div>
      </Teleport>

      <!-- Previous session state snapshot -->
      <div v-if="lastFinished?.recap?.stateSnapshot" class="prev-session">
        <div class="section-header">
          <span class="section-title">Previous Session</span>
          <span class="section-subtitle">{{ lastFinished.session.vaultSessionSlug }}</span>
        </div>

        <p class="prev-snapshot">{{ lastFinished.recap.stateSnapshot }}</p>
      </div>

      <PrepHandoffPanel :session-id="sessionId" />
      <PrepEncounterPanel :session-id="sessionId" :scene-slugs="flowSceneSlugs" :scene-names="sceneNames" />

      <!-- Suggestions bar -->
      <SuggestionsBar
        :from-threads-count="suggestionsFromThreadsCount"
        :from-previous-count="suggestionsFromPreviousCount"
      />

      <!-- Scene board -->
      <section class="scene-section">
        <div class="section-header">
          <span class="section-title">Scene board</span>
        </div>
        <SessionFlowBuilder :session-id="sessionId" />
      </section>

      <TableImageDrop owner-type="session" :owner-ref="String(sessionId)" label="Session table image" />

      <!-- Session Entities panel -->
      <section v-if="resolvedEntities.length > 0" class="entities-section">
        <div class="section-header">
          <span class="section-title">Session Entities</span>
          <span class="section-subtitle">Auto-aggregated from primary scenes</span>
        </div>
        <div class="entity-index">
          <div v-for="(entities, type) in entitiesByType" :key="type" class="entity-type-group">
            <component :is="ENTITY_TYPE_ICONS[String(type)]" :size="13" class="entity-type-icon" />
            <span
              v-for="(ent, i) in entities"
              :key="ent.slug"
              class="entity-index-item"
              @click="openSlideOver(String(type), ent.slug)"
            >
              <span v-if="i > 0" class="entity-index-sep">, </span>
              <span class="entity-index-name">{{ ent.data.name ?? ent.slug }}</span>
            </span>
          </div>
        </div>
      </section>
    </div>

    <!-- Thread sidebar -->
    <ThreadSidebar
      :threads="threads"
      :session-scenes="flowAsSessionScenes"
      :thread-scene-map="threadSceneMap"
      :scene-names="sceneNames"
      @create-thread="createThread"
      @create-scene="createSceneForThread"
    />

  </div>
</template>

<style scoped>
.prep-layout {
  display: flex;
  height: 100%;
  overflow: hidden;
}

.prep-main {
  flex: 1;
  overflow-y: auto;
  padding: 28px 32px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

/* Topbar title */
.topbar-left {
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
}
.topbar-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1;
}
.topbar-eyebrow {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 3px;
  color: var(--accent);
  opacity: 0.6;
}
.topbar-h1 {
  font-family: var(--font-display);
  font-size: 24px;
  font-weight: 400;
  color: var(--text-primary);
  margin: 0;
  letter-spacing: 0.5px;
}

/* Previous session */
.prev-session { display: flex; flex-direction: column; gap: 12px; }
.prev-snapshot {
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-secondary);
  white-space: pre-wrap;
  margin: 0;
}

/* Scene sections */
.scene-section { display: flex; flex-direction: column; gap: 12px; }

.section-header {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding-top: 12px;
  position: relative;
}
.section-header::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.35), transparent 80%);
}
.section-title {
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 400;
  color: var(--accent);
  letter-spacing: 0.3px;
}
.section-subtitle {
  font-size: 11px;
  color: var(--text-muted);
}

/* Entity index */
.entities-section { display: flex; flex-direction: column; gap: 12px; }
.entity-index {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.entity-type-group {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0 6px;
  font-size: 13px;
  line-height: 1.6;
}
.entity-type-icon {
  opacity: 0.5;
  flex-shrink: 0;
  position: relative;
  top: 2px;
}
.entity-index-item { cursor: pointer; white-space: nowrap; }
.entity-index-name {
  color: var(--text-secondary);
  transition: color var(--transition-fast);
}
.entity-index-item:hover .entity-index-name { color: var(--accent); }
.entity-index-sep { color: var(--text-muted); }

@media (max-width: 900px) {
  .prep-layout { flex-direction: column; overflow-y: auto; }
  .prep-main { flex: none; overflow-y: visible; padding: 20px 16px; }
  .prep-layout > :deep(.thread-sidebar) { width: 100%; height: auto; overflow-y: visible; padding: 0 16px; }
}
</style>
