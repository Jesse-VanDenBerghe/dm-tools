<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'

const props = defineProps<{
  currentStep: string
  steps: readonly string[]
  completedSteps: readonly string[]
}>()

const emit = defineEmits<{
  navigate: [step: string]
}>()

const labels: Record<string, string> = {
  timeline: 'Timeline',
  followups: 'Follow-ups',
  summary: 'Summary',
  threads: 'Threads',
  world: 'World',
}
</script>

<template>
  <div class="step-nav">
    <template v-for="(s, i) in steps" :key="s">
      <button
        class="step-btn"
        :class="{ active: s === currentStep, done: completedSteps.includes(s) }"
        @click="emit('navigate', s)"
      >
        {{ labels[s] ?? s }}
      </button>
      <ChevronRight v-if="i < steps.length - 1" :size="10" class="step-chevron" />
    </template>
  </div>
</template>

<style scoped>
.step-nav {
  display: flex;
  align-items: center;
  gap: 3px;
  justify-content: center;
  padding: 8px 12px;
  border-bottom: 1px solid rgba(208, 152, 92, 0.15);
}
.step-btn {
  font-size: 10px;
  padding: 3px 10px;
  border-radius: 12px;
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  transition: all var(--transition-fast);
}
.step-btn:hover { color: var(--text-secondary); }
.step-btn.active { background: rgba(208, 152, 92, 0.15); color: var(--accent); font-weight: 600; }
.step-btn.done { color: var(--green); }
.step-chevron { color: var(--text-muted); flex-shrink: 0; }
</style>
