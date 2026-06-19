<script setup lang="ts">
import { Plus } from '@lucide/vue'

interface Thread {
  id: number
  description: string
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
}>()

const emit = defineEmits<{
  createThread: []
  createScene: [threadId: number]
}>()

const coveredCount = computed(() => {
  return props.threads.filter(t => {
    const slugs = props.threadSceneMap[t.id] ?? []
    return slugs.some(slug => props.sessionScenes.some(s => s.sceneSlug === slug))
  }).length
})

const uncoveredCount = computed(() => props.threads.length - coveredCount.value)

function getLinkedScenes(threadId: number): Array<{ slug: string; name: string; role: 'target' | 'backup' }> {
  const slugs = props.threadSceneMap[threadId] ?? []
  const results: Array<{ slug: string; name: string; role: 'target' | 'backup' }> = []
  for (const slug of slugs) {
    const sessionScene = props.sessionScenes.find(s => s.sceneSlug === slug)
    if (sessionScene) {
      results.push({
        slug,
        name: props.sceneNames[slug] ?? slug,
        role: sessionScene.role as 'target' | 'backup',
      })
    }
  }
  return results
}
</script>

<template>
  <aside class="thread-sidebar">
    <div class="sidebar-header">
      <span class="sidebar-title">Open Threads</span>
      <div class="sidebar-summary">
        <span class="covered">{{ coveredCount }} covered</span>
        <span class="summary-sep">&middot;</span>
        <span class="uncovered">{{ uncoveredCount }} uncovered</span>
      </div>
    </div>

    <div class="thread-list">
      <ThreadCard
        v-for="thread in threads"
        :key="thread.id"
        :thread="thread"
        :linked-scenes="getLinkedScenes(thread.id)"
        @create-scene="emit('createScene', $event)"
      />
      <div v-if="!threads.length" class="empty-threads">
        No open threads
      </div>
    </div>

    <button class="add-thread-btn" @click="emit('createThread')">
      <Plus :size="13" /> Add thread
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
  background: linear-gradient(180deg, rgba(208, 152, 92, 0.35), transparent 80%);
}

.sidebar-header {
  padding: 16px 0 12px;
  flex-shrink: 0;
  position: relative;
}
.sidebar-header::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.25), transparent 80%);
}
.sidebar-title {
  display: block;
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 400;
  color: var(--accent);
  margin-bottom: 4px;
}
.sidebar-summary {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
}
.covered { color: var(--accent); }
.summary-sep { color: var(--text-muted); font-size: 8px; }
.uncovered { color: var(--text-muted); }

.thread-list {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 0;
  overflow-y: auto;
}

.empty-threads {
  font-size: 12px;
  color: var(--text-muted);
  font-style: italic;
  padding: 8px 0;
}

.add-thread-btn {
  margin: 0 0 14px;
  background: none;
  border: 1px dashed var(--border);
  border-radius: var(--radius-md);
  color: var(--text-muted);
  font-size: 12px;
  padding: 8px 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  transition: border-color var(--transition-fast), color var(--transition-fast);
  flex-shrink: 0;
}
.add-thread-btn:hover { border-color: var(--accent); color: var(--accent); }
</style>
