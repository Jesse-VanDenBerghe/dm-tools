<script setup lang="ts">
import { Plus, Layers, ChevronRight } from '@lucide/vue'

const route = useRoute()
const api = useApi()
const { open: openSlideOver } = useSlideOver()
const sessionId = Number(route.params.id)

// ---- Types ----
interface SessionScene {
  sceneSlug: string
  role: 'target' | 'backup'
  annotation: string | null
  sortOrder: number
}

interface VaultScene {
  data: Record<string, unknown>
  body: string
  slug: string
}

interface Thread {
  id: number
  description: string
  priority: string
  status: string
}

interface SuggestionsData {
  fromThreads: Array<{ thread: { id: number; description: string }; scenes: string[] }>
  fromPrevious: string[]
}

interface ResolvedEntity {
  data: Record<string, unknown>
  slug: string
  type: string
}

// ---- Initial data (SSR-compatible) ----
const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`),
)

// ---- Reactive state ----
const sessionScenes = ref<SessionScene[]>([])
const sceneDataMap = ref<Record<string, VaultScene>>({})
const threads = ref<Thread[]>([])
const threadSceneMap = ref<Record<number, string[]>>({})
const suggestions = ref<SuggestionsData | null>(null)
const resolvedEntities = ref<ResolvedEntity[]>([])
const loading = ref(true)

const browserVisible = ref(false)
const browserDefaultRole = ref<'target' | 'backup'>('target')

async function loadAll() {
  loading.value = true
  try {
    // Parallel: session scenes, threads, suggestions
    const [scenesRes, threadsRes, suggestionsRes] = await Promise.all([
      api.get<SessionScene[]>(`/api/sessions/${sessionId}/scenes`),
      api.get<Thread[]>('/api/threads?status=open'),
      api.get<SuggestionsData>(`/api/sessions/${sessionId}/suggestions`).catch(() => null),
    ])

    sessionScenes.value = scenesRes ?? []
    threads.value = threadsRes ?? []
    suggestions.value = suggestionsRes

    // Fetch vault scene data for each session scene (parallel)
    const uniqueSlugs = [...new Set(sessionScenes.value.map(s => s.sceneSlug))]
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
  const targetSlugs = sessionScenes.value
    .filter(s => s.role === 'target')
    .map(s => s.sceneSlug)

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

// Load on mount
onMounted(() => loadAll())

// ---- Computed ----
const targetScenes = computed(() =>
  sessionScenes.value.filter(s => s.role === 'target'),
)
const backupScenes = computed(() =>
  sessionScenes.value.filter(s => s.role === 'backup'),
)

const existingSlugs = computed(() => new Set(sessionScenes.value.map(s => s.sceneSlug)))

const sceneNames = computed(() => {
  const map: Record<string, string> = {}
  for (const [slug, data] of Object.entries(sceneDataMap.value)) {
    map[slug] = String(data.data.name ?? slug)
  }
  return map
})

// reverse map: sceneSlug -> threads[]
const sceneThreads = computed(() => {
  const map: Record<string, Array<{ id: number; description: string }>> = {}
  for (const [threadIdStr, slugs] of Object.entries(threadSceneMap.value)) {
    const threadId = Number(threadIdStr)
    const thread = threads.value.find(t => t.id === threadId)
    if (!thread) continue
    for (const slug of slugs) {
      if (!map[slug]) map[slug] = []
      map[slug].push({ id: thread.id, description: thread.description })
    }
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
async function pullScene(slug: string, role: 'target' | 'backup') {
  await api.post(`/api/sessions/${sessionId}/scenes`, { sceneSlug: slug, role })
  await loadAll()
}

async function updateSceneRole(slug: string, role: string) {
  await api.put(`/api/sessions/${sessionId}/scenes/${slug}`, { role })
  await loadAll()
}

async function updateAnnotation(slug: string, annotation: string) {
  await api.put(`/api/sessions/${sessionId}/scenes/${slug}`, { annotation })
  const scene = sessionScenes.value.find(s => s.sceneSlug === slug)
  if (scene) scene.annotation = annotation
}

async function removeScene(slug: string) {
  await api.del(`/api/sessions/${sessionId}/scenes/${slug}`)
  await loadAll()
}

async function createThread() {
  const description = window.prompt('Thread description:')
  if (!description?.trim()) return
  await api.post('/api/threads', { description: description.trim() })
  await loadAll()
}

function createSceneForThread(threadId: number) {
  navigateTo(`/world/scene/new?threadId=${threadId}`)
}

async function startSession() {
  await api.put(`/api/sessions/${sessionId}`, { phase: 'run' })
  navigateTo(`/sessions/${sessionId}/run`)
}

function openBrowser(defaultRole: 'target' | 'backup' = 'target') {
  browserDefaultRole.value = defaultRole
  browserVisible.value = true
}
</script>

<template>
  <div class="prep-layout">
    <!-- Main content -->
    <div class="prep-main">
      <!-- Phase header -->
      <div class="phase-header">
        <div class="header-left">
          <h1 class="session-label">{{ session?.vaultSessionSlug ?? 'Session' }}</h1>
          <div class="phase-tabs">
            <span class="phase-tab active">Prep</span>
            <ChevronRight :size="12" class="phase-sep" />
            <span class="phase-tab">Run</span>
            <ChevronRight :size="12" class="phase-sep" />
            <span class="phase-tab">Recap</span>
          </div>
          <span class="cmdk-hint">Cmd+K to search</span>
        </div>
        <button class="start-btn" @click="startSession">Start Session &rarr;</button>
      </div>

      <!-- Recap placeholder -->
      <div class="recap-placeholder">
        <span class="recap-icon"><Layers :size="16" /></span>
        <span>Last session recap -- <em>coming soon</em></span>
      </div>

      <!-- Suggestions bar -->
      <SuggestionsBar
        :from-threads-count="suggestionsFromThreadsCount"
        :from-previous-count="suggestionsFromPreviousCount"
        @review="openBrowser()"
      />

      <!-- Target Scenes -->
      <section class="scene-section">
        <div class="section-header">
          <span class="section-title">Target Scenes</span>
          <span class="section-count">{{ targetScenes.length }}</span>
          <button class="pull-btn" @click="openBrowser('target')"><Plus :size="13" /> Pull Scene</button>
        </div>
        <div v-if="loading && targetScenes.length === 0" class="scene-grid">
          <div class="loading-card">Loading...</div>
        </div>
        <div v-else-if="targetScenes.length > 0" class="scene-grid">
          <SceneCard
            v-for="s in targetScenes"
            :key="s.sceneSlug"
            :scene="sceneDataMap[s.sceneSlug] ?? { data: { name: s.sceneSlug }, body: '', slug: s.sceneSlug }"
            role="target"
            :annotation="s.annotation"
            :threads="sceneThreads[s.sceneSlug]"
            @update:role="updateSceneRole(s.sceneSlug, $event)"
            @update:annotation="updateAnnotation(s.sceneSlug, $event)"
            @remove="removeScene(s.sceneSlug)"
          />
        </div>
        <div v-else class="empty-state">
          <p>No target scenes yet. Pull a prepared scene or create one.</p>
          <button class="empty-pull-btn" @click="openBrowser('target')"><Plus :size="13" /> Pull Scene</button>
        </div>
      </section>

      <!-- Backup Scenes -->
      <section class="scene-section">
        <div class="section-header">
          <span class="section-title">Backup Scenes</span>
          <span class="section-count">{{ backupScenes.length }}</span>
          <button class="pull-btn" @click="openBrowser('backup')"><Plus :size="13" /> Pull Backup</button>
        </div>
        <div v-if="backupScenes.length > 0" class="scene-grid">
          <SceneCard
            v-for="s in backupScenes"
            :key="s.sceneSlug"
            :scene="sceneDataMap[s.sceneSlug] ?? { data: { name: s.sceneSlug }, body: '', slug: s.sceneSlug }"
            role="backup"
            :annotation="s.annotation"
            :threads="sceneThreads[s.sceneSlug]"
            @update:role="updateSceneRole(s.sceneSlug, $event)"
            @update:annotation="updateAnnotation(s.sceneSlug, $event)"
            @remove="removeScene(s.sceneSlug)"
          />
        </div>
        <div v-else class="backup-empty">
          <Plus :size="14" class="backup-empty-icon" />
          <span>Pull backup scenes for contingency plans</span>
        </div>
      </section>

      <!-- Session Entities panel -->
      <section v-if="resolvedEntities.length > 0" class="entities-section">
        <div class="section-header">
          <span class="section-title">Session Entities</span>
          <span class="section-subtitle">Auto-aggregated from target scenes</span>
        </div>
        <div v-for="(entities, type) in entitiesByType" :key="type" class="entity-group">
          <div class="entity-group-label">{{ type }}</div>
          <div class="entity-group-cards">
            <EntityCard
              v-for="ent in entities"
              :key="ent.slug"
              :entity-type="type"
              :slug="ent.slug"
              :data="ent.data"
              no-link
              @click="openSlideOver(String(type), ent.slug)"
            />
          </div>
        </div>
      </section>
    </div>

    <!-- Thread sidebar -->
    <ThreadSidebar
      :threads="threads"
      :session-scenes="sessionScenes"
      :thread-scene-map="threadSceneMap"
      :scene-names="sceneNames"
      @create-thread="createThread"
      @create-scene="createSceneForThread"
    />

    <!-- Scene browser modal -->
    <SceneBrowser
      :visible="browserVisible"
      :session-id="sessionId"
      :existing-slugs="existingSlugs"
      :suggestions="suggestions ?? undefined"
      @close="browserVisible = false"
      @pull="pullScene"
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

/* Phase header */
.phase-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.session-label {
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}
.phase-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
}
.phase-tab {
  font-size: 12px;
  color: var(--text-muted);
  padding: 3px 8px;
  border-radius: var(--radius-sm);
}
.phase-tab.active {
  background: var(--accent-bg);
  color: var(--accent);
  font-weight: 600;
}
.phase-sep { color: var(--text-muted); }
.cmdk-hint {
  font-size: 11px;
  color: var(--text-muted);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 3px 8px;
}
.start-btn {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  padding: 9px 22px;
  border-radius: var(--radius-md);
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.start-btn:hover { border-color: var(--accent); }

/* Recap placeholder */
.recap-placeholder {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1px dashed var(--border);
  border-radius: var(--radius-lg);
  padding: 16px 20px;
  color: var(--text-muted);
  font-size: 13px;
  font-style: italic;
}
.recap-icon { color: var(--text-muted); flex-shrink: 0; display: flex; }

/* Scene sections */
.scene-section { display: flex; flex-direction: column; gap: 12px; }

.section-header {
  display: flex;
  align-items: center;
  gap: 8px;
}
.section-title {
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-secondary);
}
.section-count {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 10px;
  background: var(--bg-tertiary);
  color: var(--text-muted);
  font-weight: 600;
}
.section-subtitle {
  font-size: 11px;
  color: var(--text-muted);
  margin-left: 4px;
}
.pull-btn {
  margin-left: auto;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 12px;
  border-radius: var(--radius-md);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: border-color var(--transition-fast), color var(--transition-fast);
}
.pull-btn:hover { border-color: var(--accent); color: var(--accent); }

.scene-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}

.loading-card {
  font-size: 13px;
  color: var(--text-muted);
  font-style: italic;
  padding: 24px;
  text-align: center;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
}

.empty-state {
  background: var(--bg-secondary);
  border: 1px dashed var(--border);
  border-radius: var(--radius-lg);
  padding: 28px;
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}
.empty-state p { margin: 0; }
.empty-pull-btn {
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  padding: 7px 14px;
  border-radius: var(--radius-md);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: border-color var(--transition-fast), color var(--transition-fast);
}
.empty-pull-btn:hover { border-color: var(--accent); color: var(--accent); }

.backup-empty {
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--bg-secondary);
  border: 1px dashed var(--border);
  border-radius: var(--radius-lg);
  padding: 16px 20px;
  color: var(--text-muted);
  font-size: 13px;
  font-style: italic;
}
.backup-empty-icon { flex-shrink: 0; }

/* Entity panel */
.entities-section { display: flex; flex-direction: column; gap: 14px; }
.entity-group { display: flex; flex-direction: column; gap: 8px; }
.entity-group-label {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-muted);
}
.entity-group-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 8px;
}
</style>
