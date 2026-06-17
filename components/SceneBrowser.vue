<script setup lang="ts">
import { X, Search } from '@lucide/vue'

interface SceneItem {
  data: Record<string, unknown>
  slug: string
}

interface SuggestionsData {
  fromThreads: Array<{ thread: { id: number; description: string }; scenes: string[] }>
  fromPrevious: string[]
}

const props = defineProps<{
  visible: boolean
  sessionId: number
  existingSlugs: Set<string>
  suggestions?: SuggestionsData
}>()

const emit = defineEmits<{
  close: []
  pull: [sceneSlug: string, role: 'target' | 'backup']
}>()

type Tab = 'browse' | 'search' | 'suggested'
const activeTab = ref<Tab>('browse')
const searchQuery = ref('')
const api = useApi()

const allScenes = ref<SceneItem[]>([])
const loadingScenes = ref(false)

watch(() => props.visible, async (v) => {
  if (v && allScenes.value.length === 0) {
    loadingScenes.value = true
    try {
      const res = await api.get<{ scene: SceneItem[] }>('/api/vault/entities?type=scene')
      allScenes.value = res.scene ?? []
    } finally {
      loadingScenes.value = false
    }
  }
}, { immediate: true })

const availableScenes = computed(() => {
  return allScenes.value.filter(s => {
    if (props.existingSlugs.has(s.slug)) return false
    const status = String(s.data.status ?? '')
    return status === 'prepared' || status === 'skipped' || status === ''
  })
})

const filteredBrowse = computed(() => {
  const q = searchQuery.value.toLowerCase().trim()
  if (!q || activeTab.value !== 'search') return availableScenes.value
  return availableScenes.value.filter(s => {
    const name = String(s.data.name ?? s.slug).toLowerCase()
    const hook = String(s.data.hook ?? '').toLowerCase()
    return name.includes(q) || hook.includes(q)
  })
})

const displayedScenes = computed<SceneItem[]>(() => {
  if (activeTab.value === 'browse') return availableScenes.value
  if (activeTab.value === 'search') return filteredBrowse.value
  return []
})

// Suggested tab data
const suggestedFromThreads = computed(() => {
  if (!props.suggestions?.fromThreads) return []
  return props.suggestions.fromThreads.flatMap(entry =>
    entry.scenes
      .filter(slug => !props.existingSlugs.has(slug))
      .map(slug => {
        const scene = allScenes.value.find(s => s.slug === slug)
        return { slug, scene, thread: entry.thread }
      }),
  )
})

const suggestedCarryover = computed(() => {
  if (!props.suggestions?.fromPrevious) return []
  return props.suggestions.fromPrevious
    .filter(slug => !props.existingSlugs.has(slug))
    .map(slug => {
      const scene = allScenes.value.find(s => s.slug === slug)
      return { slug, scene }
    })
})

const SCENE_TYPE_COLORS: Record<string, string> = {
  roleplay: '#2ab5a0',
  social: '#2ab5a0',
  combat: '#e05252',
  exploration: '#e0a030',
  puzzle: '#9b6dcf',
  travel: '#4a9ade',
}

function typeColor(sceneType: string) {
  return SCENE_TYPE_COLORS[sceneType] ?? 'var(--text-muted)'
}

function handlePull(slug: string, role: 'target' | 'backup') {
  emit('pull', slug, role)
}

function handleOverlayClick(e: MouseEvent) {
  if (e.target === e.currentTarget) emit('close')
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.visible) emit('close')
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
})
onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="visible" class="modal-overlay" @click="handleOverlayClick">
        <div class="modal-panel" role="dialog" aria-modal="true">
          <!-- Modal header -->
          <div class="modal-header">
            <span class="modal-title">Pull Scene</span>
            <button class="close-btn" @click="emit('close')"><X :size="16" /></button>
          </div>

          <!-- Tabs -->
          <div class="tab-bar">
            <button class="tab-btn" :class="{ active: activeTab === 'browse' }" @click="activeTab = 'browse'">Browse</button>
            <button class="tab-btn" :class="{ active: activeTab === 'search' }" @click="activeTab = 'search'">Search</button>
            <button class="tab-btn" :class="{ active: activeTab === 'suggested' }" @click="activeTab = 'suggested'">
              Suggested
              <span v-if="(suggestedFromThreads.length + suggestedCarryover.length) > 0" class="tab-count">
                {{ suggestedFromThreads.length + suggestedCarryover.length }}
              </span>
            </button>
          </div>

          <!-- Search input (search tab) -->
          <div v-if="activeTab === 'search'" class="search-row">
            <Search :size="14" class="search-icon" />
            <input
              v-model="searchQuery"
              class="search-input"
              placeholder="Search scenes..."
              autofocus
            />
          </div>

          <!-- Scene list -->
          <div class="scene-list">
            <div v-if="loadingScenes" class="list-empty">Loading scenes...</div>

            <!-- Browse / Search tabs -->
            <template v-if="activeTab === 'browse' || activeTab === 'search'">
              <div v-if="!loadingScenes && displayedScenes.length === 0" class="list-empty">
                No scenes available
              </div>
              <div v-for="s in displayedScenes" :key="s.slug" class="scene-row">
                <div class="scene-row-info">
                  <span
                    v-if="s.data.sceneType"
                    class="type-badge"
                    :style="{ color: typeColor(String(s.data.sceneType)), background: typeColor(String(s.data.sceneType)) + '22' }"
                  >
                    {{ s.data.sceneType }}
                  </span>
                  <span class="scene-row-name">{{ s.data.name ?? s.slug }}</span>
                </div>
                <div v-if="s.data.hook" class="scene-row-hook">{{ s.data.hook }}</div>
                <div class="scene-row-actions">
                  <button class="pull-btn target" @click="handlePull(s.slug, 'target')">Target</button>
                  <button class="pull-btn backup" @click="handlePull(s.slug, 'backup')">Backup</button>
                </div>
              </div>
            </template>

            <!-- Suggested tab -->
            <template v-if="activeTab === 'suggested'">
              <div v-if="suggestedFromThreads.length === 0 && suggestedCarryover.length === 0" class="list-empty">
                No suggestions available
              </div>

              <div v-if="suggestedFromThreads.length > 0">
                <div class="suggested-section-label">From open threads</div>
                <div v-for="item in suggestedFromThreads" :key="item.slug" class="scene-row">
                  <div class="scene-row-info">
                    <span
                      v-if="item.scene?.data.sceneType"
                      class="type-badge"
                      :style="{ color: typeColor(String(item.scene.data.sceneType)), background: typeColor(String(item.scene.data.sceneType)) + '22' }"
                    >
                      {{ item.scene.data.sceneType }}
                    </span>
                    <span class="scene-row-name">{{ item.scene?.data.name ?? item.slug }}</span>
                    <span class="thread-hint">{{ item.thread.description }}</span>
                  </div>
                  <div class="scene-row-actions">
                    <button class="pull-btn target" @click="handlePull(item.slug, 'target')">Target</button>
                    <button class="pull-btn backup" @click="handlePull(item.slug, 'backup')">Backup</button>
                  </div>
                </div>
              </div>

              <div v-if="suggestedCarryover.length > 0">
                <div class="suggested-section-label">Carryover from previous</div>
                <div v-for="item in suggestedCarryover" :key="item.slug" class="scene-row">
                  <div class="scene-row-info">
                    <span
                      v-if="item.scene?.data.sceneType"
                      class="type-badge"
                      :style="{ color: typeColor(String(item.scene.data.sceneType)), background: typeColor(String(item.scene.data.sceneType)) + '22' }"
                    >
                      {{ item.scene.data.sceneType }}
                    </span>
                    <span class="scene-row-name">{{ item.scene?.data.name ?? item.slug }}</span>
                  </div>
                  <div class="scene-row-actions">
                    <button class="pull-btn target" @click="handlePull(item.slug, 'target')">Target</button>
                    <button class="pull-btn backup" @click="handlePull(item.slug, 'backup')">Backup</button>
                  </div>
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  z-index: 500;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.modal-panel {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  width: 100%;
  max-width: 580px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6);
  overflow: hidden;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.modal-title { font-size: 15px; font-weight: 700; color: var(--text-primary); }
.close-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  transition: color var(--transition-fast), background var(--transition-fast);
}
.close-btn:hover { color: var(--text-primary); background: var(--bg-tertiary); }

.tab-bar {
  display: flex;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.tab-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 13px;
  padding: 10px 16px;
  cursor: pointer;
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: color var(--transition-fast);
}
.tab-btn:hover { color: var(--text-primary); }
.tab-btn.active {
  color: var(--accent);
}
.tab-btn.active::after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--accent);
}
.tab-count {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 8px;
  background: var(--accent-bg);
  color: var(--accent);
}

.search-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.search-icon { color: var(--text-muted); flex-shrink: 0; }
.search-input {
  flex: 1;
  background: none;
  border: none;
  outline: none;
  color: var(--text-primary);
  font-size: 13px;
}
.search-input::placeholder { color: var(--text-muted); }

.scene-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 0;
}

.list-empty {
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
  font-style: italic;
  padding: 32px 0;
}

.suggested-section-label {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-muted);
  padding: 12px 16px 6px;
}

.scene-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 16px;
  transition: background var(--transition-fast);
}
.scene-row:hover { background: var(--bg-tertiary); }

.scene-row-info {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.type-badge {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  padding: 2px 6px;
  border-radius: 3px;
  flex-shrink: 0;
}
.scene-row-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.scene-row-hook {
  font-size: 11px;
  color: var(--text-muted);
  padding-left: 16px;
  margin-top: -4px;
  width: 100%;
}
.thread-hint {
  font-size: 11px;
  color: #c084cf;
  background: #1f1a2a;
  padding: 1px 6px;
  border-radius: 3px;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 0;
}

.scene-row-actions { display: flex; gap: 5px; flex-shrink: 0; }
.pull-btn {
  font-size: 11px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: filter var(--transition-fast);
}
.pull-btn.target {
  background: var(--accent);
  color: var(--bg-primary);
  border: none;
}
.pull-btn.target:hover { filter: brightness(1.15); }
.pull-btn.backup {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-secondary);
}
.pull-btn.backup:hover { border-color: var(--accent); color: var(--accent); }

.modal-enter-active, .modal-leave-active { transition: opacity 0.15s; }
.modal-enter-from, .modal-leave-to { opacity: 0; }
.modal-enter-active .modal-panel, .modal-leave-active .modal-panel { transition: transform 0.15s; }
.modal-enter-from .modal-panel, .modal-leave-to .modal-panel { transform: scale(0.97); }
</style>
