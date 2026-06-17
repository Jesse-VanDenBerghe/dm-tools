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
  background: var(--accent-bg, rgba(42, 181, 160, 0.08));
  border: 1px solid var(--accent-border, rgba(42, 181, 160, 0.25));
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
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 10px;
}
.thread-chip { background: #1f1a2a; color: #c084cf; }
.prev-chip { background: var(--bg-tertiary); color: var(--text-muted); border: 1px solid var(--border); }

.review-btn {
  background: var(--accent);
  border: none;
  color: var(--bg-primary);
  font-size: 12px;
  font-weight: 600;
  padding: 6px 16px;
  border-radius: var(--radius-md);
  cursor: pointer;
  flex-shrink: 0;
  transition: filter var(--transition-fast);
}
.review-btn:hover { filter: brightness(1.15); }
</style>
