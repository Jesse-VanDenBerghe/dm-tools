<script setup lang="ts">
import { Sparkles } from '@lucide/vue'

const props = defineProps<{
  fromThreadsCount: number
  fromPreviousCount: number
}>()

const totalCount = computed(() => props.fromThreadsCount + props.fromPreviousCount)
</script>

<template>
  <div v-if="totalCount > 0" class="suggestions-bar">
    <div class="bar-left">
      <Sparkles :size="14" class="bar-icon" />
      <span class="bar-label">Scene suggestions available</span>
      <span v-if="fromThreadsCount > 0" class="bar-chip thread-chip ui-chip">{{ fromThreadsCount }} from threads</span>
      <span v-if="fromPreviousCount > 0" class="bar-chip prev-chip ui-chip">{{ fromPreviousCount }} carryover</span>
    </div>
  </div>
</template>

<style scoped>
.suggestions-bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 8px;
}
.suggestions-bar::after {
  content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 1px; pointer-events: none;
  background: linear-gradient(90deg, var(--accent-line), transparent 80%);
}

.bar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.bar-icon { color: var(--accent); flex-shrink: 0; }
.bar-label { font-size: 13px; color: var(--text-secondary); }
.thread-chip { color: var(--purple); border-color: rgba(144, 128, 184, 0.35); }
</style>
