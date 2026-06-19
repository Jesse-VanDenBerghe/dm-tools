<script setup lang="ts">
import { Plus, Check } from '@lucide/vue'

const props = defineProps<{
  thread: { id: number; description: string; priority: string; status: string }
  linkedScenes: Array<{ slug: string; name: string; role: 'target' | 'backup' }>
}>()

const emit = defineEmits<{
  createScene: [threadId: number]
}>()

const hasTarget = computed(() => props.linkedScenes.some(s => s.role === 'target'))
const hasBackup = computed(() => props.linkedScenes.some(s => s.role === 'backup'))
const isCovered = computed(() => props.linkedScenes.length > 0)

const leftBorderColor = computed(() => {
  if (hasTarget.value) return 'var(--accent)'
  if (hasBackup.value) return 'var(--text-muted)'
  return '#d0985c'
})

const PRIORITY_STYLES: Record<string, { color: string; bg: string }> = {
  urgent: { color: '#c85060', bg: 'transparent' },
  active: { color: '#d0985c', bg: 'transparent' },
  background: { color: 'var(--text-muted)', bg: 'transparent' },
}

const priorityStyle = computed(() => PRIORITY_STYLES[props.thread.priority] ?? PRIORITY_STYLES.background)
</script>

<template>
  <div class="thread-card" :style="{ borderLeftColor: leftBorderColor }">
    <div class="thread-header">
      <p class="thread-desc">{{ thread.description }}</p>
      <span
        v-if="thread.priority"
        class="priority-badge"
        :style="{ color: priorityStyle.color, background: priorityStyle.bg }"
      >
        {{ thread.priority }}
      </span>
    </div>

    <div v-if="isCovered" class="linked-scenes">
      <div v-for="s in linkedScenes" :key="s.slug" class="linked-scene-row">
        <Check :size="11" class="check-icon" />
        <span class="scene-link-name">{{ s.name }}</span>
        <span class="scene-link-role" :class="s.role">{{ s.role }}</span>
      </div>
    </div>
    <div v-else class="uncovered-state">
      <span class="no-scene-label">No scene prepared</span>
      <button class="create-scene-btn" @click.stop="emit('createScene', thread.id)">
        <Plus :size="11" /> Create scene
      </button>
    </div>
  </div>
</template>

<style scoped>
.thread-card {
  border-left: 2px solid var(--text-muted);
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  transition: background var(--transition-fast);
}
.thread-card:hover {
  background: var(--bg-secondary);
}

.thread-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.thread-desc {
  font-family: var(--font-display);
  font-size: 13px;
  color: var(--text-primary);
  line-height: 1.4;
  flex: 1;
  margin: 0;
  min-width: 0;
  word-wrap: break-word;
}
.priority-badge {
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 1px;
  flex-shrink: 0;
}

.linked-scenes { display: flex; flex-direction: column; gap: 4px; }
.linked-scene-row {
  display: flex;
  align-items: center;
  gap: 5px;
}
.check-icon { color: var(--accent); flex-shrink: 0; }
.scene-link-name {
  font-size: 12px;
  color: var(--text-secondary);
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.scene-link-role {
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 1px;
  flex-shrink: 0;
}
.scene-link-role.target { color: var(--accent); }
.scene-link-role.backup { color: var(--text-muted); }

.uncovered-state {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.no-scene-label { font-size: 12px; color: var(--text-muted); font-style: italic; }
.create-scene-btn {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 11px;
  padding: 4px 9px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: border-color var(--transition-fast), color var(--transition-fast);
  flex-shrink: 0;
}
.create-scene-btn:hover { border-color: var(--accent); color: var(--accent); }
</style>
