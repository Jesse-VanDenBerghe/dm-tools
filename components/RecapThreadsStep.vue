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
  <div class="ui-two-col threads-step">
    <div>
      <h2 class="ui-section-heading">Story threads <span class="ui-section-meta">{{ threads.length }} thread{{ threads.length === 1 ? '' : 's' }} · click one to log what happened</span></h2>
      <p v-if="!threads.length" class="ui-help">No story threads yet. Name one below, or let Quill suggest them.</p>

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

      <button v-if="sortedThreads.hiddenCount > 0" class="ui-text-btn show-concluded" @click="showOldConcluded = !showOldConcluded">
        {{ showOldConcluded ? 'Hide' : `Show ${sortedThreads.hiddenCount} older concluded` }} thread{{ sortedThreads.hiddenCount !== 1 ? 's' : '' }}
      </button>

      <div class="ui-field-row create-row">
        <input
          v-model="newThreadTitle"
          class="ui-underline-input"
          placeholder="Name a new thread"
          aria-label="New thread title"
          :disabled="creatingThread"
          @keydown="onCreateKeydown"
        />
        <button class="ui-btn-outline" :disabled="creatingThread || !newThreadTitle.trim()" @click="handleCreateThread">
          <Plus :size="13" /> Create
        </button>
      </div>
    </div>

    <aside class="ui-rail">
      <div class="ui-field">
        <div class="ui-label ui-label-accent">Quill</div>
        <button class="ui-btn-outline suggest" :disabled="isSuggesting" @click="fetchSuggestions">
          <Loader2 v-if="isSuggesting" :size="13" class="spin" />
          <Sparkles v-else :size="13" />
          {{ isSuggesting ? 'Reading the timeline…' : 'Suggest from the timeline' }}
        </button>
        <p class="ui-help">Proposes new threads and developments for existing ones. Nothing changes until you accept.</p>
      </div>

      <div v-if="visibleNewThreadSuggestions.length" class="ui-field">
        <div class="ui-label">New threads</div>
        <ul class="ui-list">
          <li v-for="(s, i) in suggestions!.newThreads" v-show="!dismissedNewThreads.has(i)" :key="`nt-${i}`" class="suggestion">
            <strong>{{ s.title }}</strong>
            <span v-if="s.description">{{ s.description }}</span>
            <div class="suggestion-actions">
              <button class="ui-text-btn accept" @click="acceptNewThread(i)"><Check :size="11" /> Accept</button>
              <button class="ui-text-btn" @click="dismissNewThread(i)"><X :size="11" /> Dismiss</button>
            </div>
          </li>
        </ul>
      </div>

      <div v-if="visibleDevelopmentSuggestions.length" class="ui-field">
        <div class="ui-label">Developments</div>
        <ul class="ui-list">
          <li v-for="(s, i) in suggestions!.developments" v-show="!dismissedDevelopments.has(i)" :key="`dev-${i}`" class="suggestion">
            <strong>{{ s.threadTitle }}</strong>
            <span>{{ s.content }}</span>
            <div class="suggestion-actions">
              <button class="ui-text-btn accept" @click="acceptDevelopment(i)"><Check :size="11" /> Accept</button>
              <button class="ui-text-btn" @click="dismissDevelopment(i)"><X :size="11" /> Dismiss</button>
            </div>
          </li>
        </ul>
      </div>
    </aside>
  </div>
</template>

<style scoped>
/* threads-only pieces; shared looks live in assets/css/ui.css */
.thread-list { display: flex; flex-direction: column; }
.show-concluded { margin-top: 12px; font-size: 12px; }
.create-row { margin-top: 18px; }
.suggest { align-self: flex-start; }
.suggestion { position: relative; display: flex; flex-direction: column; gap: 3px; padding: 10px 0; }
.suggestion::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 1px; background: linear-gradient(90deg, var(--accent-line), transparent 80%); }
.suggestion strong { font-family: var(--font-display); font-size: 15px; font-weight: 400; color: var(--text-primary); }
.suggestion span { font-size: 12px; line-height: 1.5; color: var(--text-secondary); }
.suggestion-actions { display: flex; gap: 14px; margin-top: 4px; }
.suggestion-actions .ui-text-btn { font-size: 12px; }
.accept { color: var(--accent); }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
