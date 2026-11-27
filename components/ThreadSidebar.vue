<script setup lang="ts">
import { Plus } from '@lucide/vue'

interface Thread {
  id: number
  title: string
  priority: string
  status: string
}

interface SessionScene {
  sceneSlug: string
  role: string
}

const props = defineProps<{
  threads: Thread[]
  sessionScenes: SessionScene[]
  threadSceneMap: Record<number, string[]>
  sceneNames: Record<string, string>
  error?: string
}>()

const emit = defineEmits<{
  createThread: []
  createScene: [threadId: number]
  linkScene: [threadId: number]
  unlinkScene: [threadId: number, sceneSlug: string]
}>()

const coveredCount = computed(() => {
  return props.threads.filter(t => {
    const slugs = props.threadSceneMap[t.id] ?? []
    return slugs.some(slug => props.sessionScenes.some(s => s.sceneSlug === slug))
  }).length
})

const uncoveredCount = computed(() => props.threads.length - coveredCount.value)

// every scene linked to the thread; role is null when the scene isn't in this session's flow
function getLinkedScenes(threadId: number): Array<{ slug: string; name: string; role: 'target' | 'backup' | null }> {
  return (props.threadSceneMap[threadId] ?? []).map(slug => ({
    slug,
    name: props.sceneNames[slug] ?? slug,
    role: (props.sessionScenes.find(s => s.sceneSlug === slug)?.role as 'target' | 'backup' | undefined) ?? null,
  }))
}
</script>

<template>
  <aside class="thread-sidebar">
    <div class="sidebar-header">
      <h2 class="sidebar-title ui-section-heading">Open threads</h2>
      <div class="sidebar-summary">
        <span class="covered">{{ coveredCount }} covered</span>
        <span class="summary-sep">&middot;</span>
        <span class="uncovered">{{ uncoveredCount }} uncovered</span>
      </div>
    </div>

    <p v-if="error" class="ui-error" role="alert">{{ error }}</p>
    <div class="thread-list">
      <ThreadCard
        v-for="thread in threads"
        :key="thread.id"
        :thread="thread"
        :linked-scenes="getLinkedScenes(thread.id)"
        @create-scene="emit('createScene', $event)"
        @link-scene="emit('linkScene', $event)"
        @unlink-scene="(id: number, slug: string) => emit('unlinkScene', id, slug)"
      />
      <div v-if="!threads.length" class="empty-threads ui-muted">
        No open threads
      </div>
    </div>

    <button type="button" class="add-thread-btn ui-text-btn" @click="emit('createThread')">
      <Plus :size="14" /> Add thread
    </button>
  </aside>
</template>

<style scoped>
.thread-sidebar {
  width: 280px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
  height: 100%;
  overflow-y: auto;
  padding-left: 20px;
  position: relative;
  min-width: 0;
}
.thread-sidebar::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  width: 1px;
  background: linear-gradient(180deg, var(--accent-line-strong), transparent 80%);
}

.sidebar-header { flex-shrink: 0; }
.sidebar-title { margin-bottom: 6px; }
.sidebar-summary {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}
.covered { color: var(--accent); }
.summary-sep { color: var(--text-muted); }
.uncovered { color: var(--text-muted); }

.thread-list {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 0;
  overflow-y: auto;
}

.empty-threads { padding: 8px 0; }

.add-thread-btn { margin: 0 0 14px; color: var(--accent); flex-shrink: 0; }
.add-thread-btn:hover { color: var(--accent-hover); }
</style>
