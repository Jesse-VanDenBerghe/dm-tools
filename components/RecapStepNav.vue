<script setup lang="ts">
import { Check } from '@lucide/vue'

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
  scenes: 'Scenes',
  world: 'World',
}
</script>

<template>
  <nav class="step-nav ui-pills" aria-label="Recap steps">
    <button
      v-for="(s, i) in steps"
      :key="s"
      type="button"
      class="ui-pill step-btn"
      :class="{ active: s === currentStep, done: completedSteps.includes(s) }"
      :aria-current="s === currentStep ? 'step' : undefined"
      @click="emit('navigate', s)"
    >
      <Check v-if="completedSteps.includes(s)" :size="11" />
      <span v-else class="step-num">{{ i + 1 }}</span>
      {{ labels[s] ?? s }}
    </button>
  </nav>
</template>

<style scoped>
/* pills come from .ui-pill in assets/css/ui.css */
.step-nav { margin-top: 18px; }
.step-num { font-size: 10px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.step-btn.done:not(.active) { color: var(--green); }
.step-btn.active .step-num { color: var(--accent); }
</style>
