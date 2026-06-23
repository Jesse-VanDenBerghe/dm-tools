<script setup lang="ts">
import { Plus, Sparkles, Check, X, Loader2 } from '@lucide/vue'
import type { Thread } from '~/server/utils/db'

const props = defineProps<{ sessionId: number }>()

const { threads, developments, threadEntities, refresh, createThread, updateThread, addDevelopment, deleteDevelopment, setEntities } = useThreads()

onMounted(() => refresh())

// Sort: active first, then dormant, then concluded THIS session, hide concluded from prior sessions by default
const showOldConcluded = ref(false)

// Track threads concluded during this recap session (not by sourceSessionId which tracks creation)
const concludedIds = ref(new Set<number>())

const sortedThreads = computed(() => {
  const active: Thread[] = []
  const dormant: Thread[] = []
  const concludedThisSession: Thread[] = []
  const concludedOther: Thread[] = []

  for (const t of threads.value) {
    if (t.status === 'active') active.push(t)
    else if (t.status === 'dormant') dormant.push(t)
    else if (t.status === 'concluded' && concludedIds.value.has(t.id)) concludedThisSession.push(t)
    else concludedOther.push(t)
  }

  const visible = [...active, ...dormant, ...concludedThisSession]
  if (showOldConcluded.value) visible.push(...concludedOther)
  return { visible, hiddenCount: concludedOther.length }
})

// Wiring card events to composable
async function handleAddDevelopment(threadId: number, sessionId: number, content: string) {
  await addDevelopment(threadId, sessionId, content)
}

async function handleDeleteDevelopment(threadId: number, devId: number) {
  await deleteDevelopment(threadId, devId)
}

async function handleUpdateThread(id: number, updates: Record<string, unknown>) {
  if (updates.status === 'concluded') {
    concludedIds.value = new Set([...concludedIds.value, id])
  }
  await updateThread(id, updates)
}

async function handleSetEntities(threadId: number, entities: { entityType: string; entitySlug: string }[]) {
  await setEntities(threadId, entities)
}

// Create new thread
const newThreadTitle = ref('')
const creatingThread = ref(false)

async function handleCreateThread() {
  const title = newThreadTitle.value.trim()
  if (!title) return
  creatingThread.value = true
  try {
    await createThread(title, props.sessionId)
    newThreadTitle.value = ''
  } finally {
    creatingThread.value = false
  }
}

function onCreateKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    handleCreateThread()
  }
}

// AI suggestions
const isSuggesting = ref(false)
const suggestions = ref<{
  newThreads: Array<{ title: string; description: string }>
  developments: Array<{ threadTitle: string; content: string }>
} | null>(null)
const dismissedNewThreads = ref<Set<number>>(new Set())
const dismissedDevelopments = ref<Set<number>>(new Set())

async function fetchSuggestions() {
  isSuggesting.value = true
  suggestions.value = null
  dismissedNewThreads.value = new Set()
  dismissedDevelopments.value = new Set()
  try {
    const api = useApi()
    const result = await api.post<{
      newThreads: Array<{ title: string; description: string }>
      developments: Array<{ threadTitle: string; content: string }>
    }>(`/api/sessions/${props.sessionId}/recap/suggest-threads`, {})
    suggestions.value = result
  } finally {
    isSuggesting.value = false
  }
}

async function acceptNewThread(idx: number) {
  if (!suggestions.value) return
  const s = suggestions.value.newThreads[idx]
  if (!s) return
  await createThread(s.title, props.sessionId, s.description || undefined)
  dismissedNewThreads.value = new Set([...dismissedNewThreads.value, idx])
}

function dismissNewThread(idx: number) {
  dismissedNewThreads.value = new Set([...dismissedNewThreads.value, idx])
}

async function acceptDevelopment(idx: number) {
  if (!suggestions.value) return
  const s = suggestions.value.developments[idx]
  if (!s) return
  // Find a matching thread by title
  const matchedThread = threads.value.find(t =>
    t.title.toLowerCase().includes(s.threadTitle.toLowerCase()) ||
    s.threadTitle.toLowerCase().includes(t.title.toLowerCase())
  )
  if (matchedThread) {
    await addDevelopment(matchedThread.id, props.sessionId, s.content)
  }
  dismissedDevelopments.value = new Set([...dismissedDevelopments.value, idx])
}

function dismissDevelopment(idx: number) {
  dismissedDevelopments.value = new Set([...dismissedDevelopments.value, idx])
}

const visibleNewThreadSuggestions = computed(() =>
  (suggestions.value?.newThreads ?? []).filter((_, i) => !dismissedNewThreads.value.has(i))
)

const visibleDevelopmentSuggestions = computed(() =>
  (suggestions.value?.developments ?? []).filter((_, i) => !dismissedDevelopments.value.has(i))
)

const hasSuggestions = computed(() =>
  visibleNewThreadSuggestions.value.length > 0 || visibleDevelopmentSuggestions.value.length > 0
)
</script>

<template>
  <div class="threads-step">
    <!-- AI suggest bar -->
    <div class="suggest-bar">
      <button class="suggest-btn" :disabled="isSuggesting" @click="fetchSuggestions">
        <Loader2 v-if="isSuggesting" :size="13" class="spin" />
        <Sparkles v-else :size="13" />
        {{ isSuggesting ? 'Analyzing timeline...' : 'Suggest from Timeline' }}
      </button>
      <span class="suggest-hint">AI reads the cleaned timeline and proposes new threads and developments</span>
    </div>

    <!-- AI suggestion cards -->
    <div v-if="hasSuggestions" class="suggestions-block">
      <div class="suggestions-title">AI Suggestions</div>

      <div v-if="visibleNewThreadSuggestions.length" class="suggestion-group">
        <div class="suggestion-group-label">New Threads</div>
        <div
          v-for="(s, i) in suggestions!.newThreads"
          v-show="!dismissedNewThreads.has(i)"
          :key="`nt-${i}`"
          class="suggestion-card"
        >
          <div class="suggestion-content">
            <span class="suggestion-title">{{ s.title }}</span>
            <span v-if="s.description" class="suggestion-desc">{{ s.description }}</span>
          </div>
          <div class="suggestion-actions">
            <button class="sug-accept" @click="acceptNewThread(i)">
              <Check :size="11" />
              Accept
            </button>
            <button class="sug-dismiss" @click="dismissNewThread(i)">
              <X :size="11" />
            </button>
          </div>
        </div>
      </div>

      <div v-if="visibleDevelopmentSuggestions.length" class="suggestion-group">
        <div class="suggestion-group-label">Developments</div>
        <div
          v-for="(s, i) in suggestions!.developments"
          v-show="!dismissedDevelopments.has(i)"
          :key="`dev-${i}`"
          class="suggestion-card"
        >
          <div class="suggestion-content">
            <span class="suggestion-title">{{ s.threadTitle }}</span>
            <span class="suggestion-desc">{{ s.content }}</span>
          </div>
          <div class="suggestion-actions">
            <button class="sug-accept" @click="acceptDevelopment(i)">
              <Check :size="11" />
              Accept
            </button>
            <button class="sug-dismiss" @click="dismissDevelopment(i)">
              <X :size="11" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Thread list -->
    <div v-if="!threads.length" class="threads-empty">
      No story threads yet. Create one below or use Suggest from Timeline.
    </div>

    <div class="thread-list">
      <ThreadStoryCard
        v-for="thread in sortedThreads.visible"
        :key="thread.id"
        :thread="thread"
        :developments="developments[thread.id] ?? []"
        :entities="threadEntities[thread.id] ?? []"
        :session-id="sessionId"
        @add-development="handleAddDevelopment"
        @delete-development="handleDeleteDevelopment"
        @update-thread="handleUpdateThread"
        @set-entities="handleSetEntities"
      />
    </div>

    <!-- Show hidden concluded threads -->
    <button
      v-if="sortedThreads.hiddenCount > 0"
      class="show-concluded-btn"
      @click="showOldConcluded = !showOldConcluded"
    >
      {{ showOldConcluded ? 'Hide' : `Show ${sortedThreads.hiddenCount} older concluded` }} thread{{ sortedThreads.hiddenCount !== 1 ? 's' : '' }}
    </button>

    <!-- Create new thread -->
    <div class="create-row">
      <input
        v-model="newThreadTitle"
        class="create-input"
        placeholder="New thread title..."
        :disabled="creatingThread"
        @keydown="onCreateKeydown"
      />
      <button
        class="create-btn"
        :disabled="creatingThread || !newThreadTitle.trim()"
        @click="handleCreateThread"
      >
        <Plus :size="13" />
        Create
      </button>
    </div>
  </div>
</template>

<style scoped>
.threads-step {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Suggest bar */
.suggest-bar {
  display: flex;
  align-items: center;
  gap: 12px;
}

.suggest-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: 1px solid var(--accent);
  color: var(--accent);
  font-size: 12px;
  font-family: inherit;
  padding: 6px 14px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background var(--transition-fast), opacity var(--transition-fast);
  flex-shrink: 0;
}

.suggest-btn:hover:not(:disabled) {
  background: rgba(208, 152, 92, 0.1);
}

.suggest-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.suggest-hint {
  font-size: 11px;
  color: var(--text-muted);
}

/* AI suggestions block */
.suggestions-block {
  border: 1px dashed var(--accent);
  border-radius: var(--radius-md);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: rgba(208, 152, 92, 0.03);
}

.suggestions-title {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: var(--accent);
  font-weight: 600;
}

.suggestion-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.suggestion-group-label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--text-muted);
  font-weight: 600;
}

.suggestion-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border: 1px dashed var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
}

.suggestion-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.suggestion-title {
  font-size: 13px;
  font-family: var(--font-display);
  font-weight: 600;
  color: var(--text-primary);
}

.suggestion-desc {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.4;
}

.suggestion-actions {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-shrink: 0;
}

.sug-accept {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  font-size: 11px;
  font-family: inherit;
  padding: 3px 8px;
  cursor: pointer;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}

.sug-accept:hover {
  color: var(--green);
  border-color: var(--green);
}

.sug-dismiss {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 3px;
  transition: color var(--transition-fast);
}

.sug-dismiss:hover {
  color: var(--red);
}

/* Thread list */
.threads-empty {
  font-size: 13px;
  color: var(--text-muted);
  font-style: italic;
  text-align: center;
  padding: 24px 0;
}

.thread-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* Show older concluded */
.show-concluded-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 11px;
  font-family: inherit;
  cursor: pointer;
  padding: 2px 0;
  text-align: left;
  transition: color var(--transition-fast);
}

.show-concluded-btn:hover {
  color: var(--text-secondary);
}

/* Create row */
.create-row {
  display: flex;
  gap: 8px;
  align-items: center;
  padding-top: 4px;
  border-top: 1px solid var(--border);
}

.create-input {
  flex: 1;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: 13px;
  font-family: inherit;
  padding: 7px 12px;
  outline: none;
  transition: border-color var(--transition-fast);
}

.create-input:focus {
  border-color: var(--accent);
}

.create-input::placeholder {
  color: var(--text-muted);
}

.create-input:disabled {
  opacity: 0.5;
}

.create-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: none;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-secondary);
  font-size: 12px;
  font-family: inherit;
  padding: 7px 14px;
  cursor: pointer;
  flex-shrink: 0;
  transition: color var(--transition-fast), border-color var(--transition-fast), background var(--transition-fast);
}

.create-btn:hover:not(:disabled) {
  color: var(--accent);
  border-color: var(--accent);
  background: rgba(208, 152, 92, 0.06);
}

.create-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Spinner */
.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
