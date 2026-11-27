<script setup lang="ts">
import { Plus, Check, Link2, X } from '@lucide/vue'

// role is the scene's place in this session's flow; null = linked to the thread but not planned for this session
type LinkedScene = { slug: string; name: string; role: 'target' | 'backup' | null }

const props = defineProps<{
  thread: { id: number; title: string; priority: string; status: string }
  linkedScenes: LinkedScene[]
}>()

const emit = defineEmits<{
  createScene: [threadId: number]
  linkScene: [threadId: number]
  unlinkScene: [threadId: number, sceneSlug: string]
}>()

const hasTarget = computed(() => props.linkedScenes.some(s => s.role === 'target'))
const hasBackup = computed(() => props.linkedScenes.some(s => s.role === 'backup'))

const markerColor = computed(() => {
  if (hasTarget.value) return 'var(--accent)'
  if (hasBackup.value) return 'var(--text-muted)'
  return 'var(--border)'
})

const PRIORITY_STYLES: Record<string, { color: string; bg: string }> = {
  urgent: { color: '#c85060', bg: 'transparent' },
  active: { color: '#d0985c', bg: 'transparent' },
  background: { color: 'var(--text-muted)', bg: 'transparent' },
}

const priorityStyle = computed(() => PRIORITY_STYLES[props.thread.priority] ?? PRIORITY_STYLES.background)
</script>

<template>
  <div class="thread-card ui-divider">
    <div class="thread-header">
      <span class="thread-marker" :style="{ background: markerColor }" aria-hidden="true" />
      <p class="thread-desc">{{ thread.title }}</p>
      <span
        v-if="thread.priority"
        class="ui-chip priority-badge"
        :style="{ color: priorityStyle.color }"
      >
        {{ thread.priority }}
      </span>
    </div>

    <div v-if="linkedScenes.length" class="linked-scenes">
      <div v-for="s in linkedScenes" :key="s.slug" class="linked-scene-row" :class="{ outside: !s.role }">
        <Check v-if="s.role" :size="11" class="check-icon" />
        <Link2 v-else :size="11" class="check-icon" />
        <span class="scene-link-name">{{ s.name }}</span>
        <span class="ui-label scene-link-role" :class="s.role">{{ s.role ?? 'not this session' }}</span>
        <button type="button" class="unlink-btn" :aria-label="`Unlink ${s.name}`" @click.stop="emit('unlinkScene', thread.id, s.slug)"><X :size="12" /></button>
      </div>
    </div>
    <div class="thread-actions">
      <span v-if="!linkedScenes.length" class="no-scene-label">No scene linked</span>
      <button type="button" class="ui-text-btn link-scene-btn" @click.stop="emit('linkScene', thread.id)">
        <Link2 :size="11" /> Link scene
      </button>
      <button type="button" class="ui-text-btn create-scene-btn" @click.stop="emit('createScene', thread.id)">
        <Plus :size="11" /> Create scene
      </button>
    </div>
  </div>
</template>

<style scoped>
/* open row: hairline below, small dot shows coverage (copper = target, muted = backup, empty = none) */
.thread-card { display: flex; flex-direction: column; gap: 6px; padding: 10px 4px; transition: background var(--transition-fast); }
.thread-card:hover { background: var(--accent-bg); }

.thread-header { display: flex; align-items: baseline; gap: 8px; }
.thread-marker { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; transform: translateY(-2px); }
.thread-desc {
  flex: 1; min-width: 0; margin: 0; word-wrap: break-word;
  font-family: var(--font-display); font-size: 15px; line-height: 1.4; color: var(--text-primary);
}
.priority-badge { border-color: currentColor; text-transform: lowercase; }

.linked-scenes { display: flex; flex-direction: column; gap: 4px; padding-left: 14px; }
.linked-scene-row { display: flex; align-items: center; gap: 6px; }
.check-icon { color: var(--accent); flex-shrink: 0; }
.linked-scene-row.outside .check-icon { color: var(--text-muted); }
.scene-link-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--text-secondary); }
.scene-link-role { flex-shrink: 0; }
.scene-link-role.target { color: var(--accent); }
.unlink-btn {
  width: 18px; height: 18px; padding: 0; flex-shrink: 0; display: inline-grid; place-items: center;
  background: none; border: none; color: var(--text-muted); opacity: 0; transition: opacity var(--transition-fast), color var(--transition-fast);
}
.linked-scene-row:hover .unlink-btn, .unlink-btn:focus-visible { opacity: 1; }
.unlink-btn:hover { color: var(--red); }

.thread-actions { display: flex; align-items: center; gap: 14px; padding-left: 14px; }
.no-scene-label { margin-right: auto; font-size: 12px; color: var(--text-muted); font-style: italic; }
.link-scene-btn, .create-scene-btn { font-size: 12px; flex-shrink: 0; }
.link-scene-btn:hover, .create-scene-btn:hover { color: var(--accent); }
</style>
