<script setup lang="ts">
import { recapFacts } from '~/utils/recapFacts'
import type { Session, SessionRecap } from '~/server/utils/db'
import type { VaultScene, ResolvedEntity } from '~/types/entities'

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
  api.get<Record<string, unknown> & { title?: string | null; sessionNumber?: number | null }>(`/api/sessions/${sessionId}`),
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
// session cover (also its table image); shown behind the header as soon as it's uploaded
const coverFile = ref<string | null>(null)
const suggestions = ref<SuggestionsData | null>(null)
const resolvedEntities = ref<ResolvedEntity[]>([])
const lastFinished = ref<{ session: Session; recap: SessionRecap } | null>(null)
const lastFacts = computed(() => recapFacts(lastFinished.value?.recap?.stateSnapshot))
// the phase shows in the phase controls beside it
const prepEyebrow = computed(() => session.value?.sessionNumber ? `Session ${session.value.sessionNumber}` : '')
const prepStats = computed(() => {
  const scenes = flowSceneSlugs.value.length
  return [`${scenes} scene${scenes === 1 ? '' : 's'} on the board`, threads.value.length && `${threads.value.length} open thread${threads.value.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')
})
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
    await ensureSceneData(Object.values(newThreadMap).flat())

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

// Fetch vault data for scenes we only know by slug (flow blocks, thread links)
async function ensureSceneData(slugs: string[]) {
  const missing = [...new Set(slugs)].filter(s => !sceneDataMap.value[s])
  if (!missing.length) return
  const results = await Promise.all(
    missing.map(slug => api.get<VaultScene>(`/api/vault/scene/${slug}`).catch(() => null)),
  )
  const updated = { ...sceneDataMap.value }
  results.forEach((res, i) => { if (res) updated[missing[i]!] = res })
  sceneDataMap.value = updated
}

// Re-resolve entities when flow blocks change
watch(() => flowBlocks.value.map(b => ({ sceneSlug: b.sceneSlug, blockType: b.blockType })), async (newBlocks) => {
  await ensureSceneData(newBlocks.flatMap(b => b.sceneSlug ? [b.sceneSlug] : []))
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
  navigateTo({ path: '/world/scene/new', query: { threadId, returnTo: `/sessions/${sessionId}/prep` } })
}

// ---- Thread ↔ scene links ----
const linkingThreadId = ref<number | null>(null)
const linkError = ref('')
async function saveThreadScenes(threadId: number, sceneSlugs: string[]) {
  linkError.value = ''
  try {
    const saved = await api.put<string[]>(`/api/threads/${threadId}/scenes`, { sceneSlugs })
    threadSceneMap.value = { ...threadSceneMap.value, [threadId]: saved }
    await ensureSceneData(saved)
  } catch {
    linkError.value = 'Could not update the thread’s scenes.'
  }
}
async function linkScene(entity: { entitySlug: string }) {
  const threadId = linkingThreadId.value
  linkingThreadId.value = null
  if (threadId === null) return
  await saveThreadScenes(threadId, [...(threadSceneMap.value[threadId] ?? []), entity.entitySlug])
}
function unlinkScene(threadId: number, sceneSlug: string) {
  return saveThreadScenes(threadId, (threadSceneMap.value[threadId] ?? []).filter(s => s !== sceneSlug))
}
</script>

<template>
  <div class="prep-page">
  <!-- header spans both columns; main content and the thread sidebar start under it -->
  <div class="prep-hero">
    <SessionHeader :session-id="sessionId" :phase="String(session?.phase ?? 'prep')" :eyebrow="prepEyebrow" :title="String(session?.title || session?.vaultSessionSlug || 'Untitled session')" :stats="prepStats" :images="coverFile ? [`/api/table/images/${coverFile}`] : undefined">
      <template #tools>
        <TableImageDrop owner-type="session" :owner-ref="String(sessionId)" label="Cover image" :thumb="false" class="hero-cover" @filename="coverFile = $event" />
      </template>
    </SessionHeader>
  </div>
  <div class="prep-layout">
    <!-- Main content -->
    <div class="prep-main">

      <!-- Previous session state snapshot -->
      <section v-if="lastFacts.length && lastFinished" class="prev-session">
        <h2 class="ui-section-heading">
          Where things stand
          <span class="ui-section-meta">After {{ lastFinished.session.title || lastFinished.session.vaultSessionSlug }}</span>
        </h2>
        <dl class="ui-facts facts-grid">
          <div v-for="(fact, i) in lastFacts" :key="i">
            <dt v-if="fact.label">{{ fact.label }}</dt>
            <dd>{{ fact.value }}</dd>
          </div>
        </dl>
      </section>

      <PrepHandoffPanel :session-id="sessionId" />
      <PrepEncounterPanel :session-id="sessionId" :scene-slugs="flowSceneSlugs" :scene-names="sceneNames" />

      <!-- Suggestions bar -->
      <SuggestionsBar
        :from-threads-count="suggestionsFromThreadsCount"
        :from-previous-count="suggestionsFromPreviousCount"
      />

      <!-- Scene board -->
      <section class="scene-section">
        <h2 class="ui-section-heading">Scene board <span class="ui-section-meta">Situations you can run, skip or improvise around</span></h2>
        <SessionFlowBuilder :session-id="sessionId" />
      </section>


      <!-- Session Entities panel -->
      <section v-if="resolvedEntities.length > 0" class="entities-section">
        <h2 class="ui-section-heading">Session entities <span class="ui-section-meta">Gathered from the scenes on the board</span></h2>
        <div class="entity-index">
          <div v-for="(entities, type) in entitiesByType" :key="type" class="entity-type-group">
            <span class="ui-label entity-type">{{ type }}</span>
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
      :error="linkError"
      @create-thread="createThread"
      @create-scene="createSceneForThread"
      @link-scene="linkingThreadId = $event"
      @unlink-scene="unlinkScene"
    />
    <EntityPickerPopover
      :visible="linkingThreadId !== null"
      :entity-types="['scene']"
      :excluded-slugs="linkingThreadId !== null ? threadSceneMap[linkingThreadId] ?? [] : []"
      label="Link a scene to this thread"
      @select="linkScene"
      @close="linkingThreadId = null"
    />

  </div>
  </div>
</template>

<style scoped>
/* prep frame: scrolling main column + thread sidebar; shared looks live in assets/css/ui.css */
.prep-page { display: flex; flex-direction: column; height: 100%; }
.prep-hero { padding: 28px 32px 0; flex-shrink: 0; }
.prep-layout { display: flex; flex: 1; min-height: 0; overflow: hidden; }
.hero-cover :deep(.tid-label) { min-width: 0; }
.prep-main { flex: 1; overflow-y: auto; padding: 8px 32px 48px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.facts-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px 32px; }
.scene-section, .entities-section, .prev-session { display: flex; flex-direction: column; }
.entity-index { display: flex; flex-direction: column; gap: 8px; }
.entity-type-group { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 6px; font-size: 13px; line-height: 1.6; }
.entity-type { min-width: 90px; }
.entity-index-item { cursor: pointer; white-space: nowrap; }
.entity-index-name { color: var(--text-secondary); transition: color var(--transition-fast); }
.entity-index-item:hover .entity-index-name { color: var(--accent); }
.entity-index-sep { color: var(--text-muted); }

@media (max-width: 900px) {
  .prep-hero { padding: 20px 16px 0; }
  .prep-layout { flex-direction: column; overflow-y: auto; }
  .prep-main { flex: none; overflow-y: visible; padding: 20px 16px; }
  .prep-layout > :deep(.thread-sidebar) { width: 100%; height: auto; overflow-y: visible; padding: 0 16px; }
}
</style>
