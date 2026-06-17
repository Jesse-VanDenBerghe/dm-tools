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
  if (hasBackup.value) return 'var(--border)'
  return '#e0a030'
})

const PRIORITY_STYLES: Record<string, { color: string; bg: string }> = {
  urgent: { color: '#e05252', bg: '#2a1a1a' },
  active: { color: '#e0a030', bg: '#2a2010' },
  background: { color: 'var(--text-muted)', bg: 'var(--bg-tertiary)' },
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
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-left: 3px solid var(--border);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.thread-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.thread-desc {
  font-size: 13px;
  color: var(--text-primary);
  line-height: 1.4;
  flex: 1;
  margin: 0;
}
.priority-badge {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  padding: 2px 7px;
  border-radius: 4px;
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
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.scene-link-role {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  padding: 1px 6px;
  border-radius: 3px;
  flex-shrink: 0;
}
.scene-link-role.target { background: var(--accent-bg); color: var(--accent); }
.scene-link-role.backup { background: var(--bg-tertiary); color: var(--text-muted); }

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
