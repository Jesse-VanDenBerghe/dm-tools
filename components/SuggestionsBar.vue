<script setup lang="ts">
import { Sparkles } from '@lucide/vue'

const props = defineProps<{
  fromThreadsCount: number
  fromPreviousCount: number
}>()

const emit = defineEmits<{
  review: []
}>()

const totalCount = computed(() => props.fromThreadsCount + props.fromPreviousCount)
</script>

<template>
  <div v-if="totalCount > 0" class="suggestions-bar">
    <div class="bar-left">
      <Sparkles :size="14" class="bar-icon" />
      <span class="bar-label">Scene suggestions available</span>
      <span v-if="fromThreadsCount > 0" class="bar-chip thread-chip">{{ fromThreadsCount }} from threads</span>
      <span v-if="fromPreviousCount > 0" class="bar-chip prev-chip">{{ fromPreviousCount }} carryover</span>
    </div>
    <button class="review-btn" @click="emit('review')">Review</button>
  </div>
</template>

<style scoped>
.suggestions-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-md);
  padding: 10px 14px;
}

.bar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.bar-icon { color: var(--accent); flex-shrink: 0; }
.bar-label { font-size: 13px; color: var(--text-secondary); }

.bar-chip {
  font-size: 10px;
  color: var(--text-muted);
}
.thread-chip { color: var(--purple); }
.prev-chip { color: var(--text-muted); }

.review-btn {
  background: var(--accent);
  border: none;
  color: var(--bg-primary);
  font-size: 12px;
  font-weight: 600;
  padding: 6px 16px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  flex-shrink: 0;
  transition: background var(--transition-fast);
}
.review-btn:hover { background: var(--accent-hover); }
</style>
