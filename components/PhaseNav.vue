<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'

const props = defineProps<{
  sessionId: number
  currentPhase: string
}>()

const api = useApi()
const router = useRouter()

const allPhases = ['prep', 'run', 'recap', 'finished'] as const
const phases = computed(() =>
  props.currentPhase === 'finished' ? allPhases : allPhases.slice(0, 3)
)

async function goToPhase(phase: string) {
  if (phase === props.currentPhase) return
  await api.put(`/api/sessions/${props.sessionId}`, { phase })
  router.push(`/sessions/${props.sessionId}/${phase}`)
}
</script>

<template>
  <div class="phase-nav">
    <template v-for="(phase, i) in phases" :key="phase">
      <ChevronRight v-if="i > 0" :size="12" class="phase-sep" />
      <button
        class="phase-tab"
        :class="{ active: phase === currentPhase }"
        @click="goToPhase(phase)"
      >
        {{ phase.charAt(0).toUpperCase() + phase.slice(1) }}
      </button>
    </template>
  </div>
</template>

<style scoped>
.phase-nav { display: flex; align-items: center; gap: 4px; }
.phase-tab {
  font-size: 9px; font-weight: 600; color: var(--text-muted);
  text-transform: uppercase; letter-spacing: 1.5px;
  background: none; border: none; cursor: pointer; padding: 4px 10px;
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast), background var(--transition-fast);
}
.phase-tab:hover { color: var(--text-primary); background: var(--bg-hover); }
.phase-tab.active {
  color: var(--bg-primary); background: var(--accent);
  cursor: default;
}
.phase-sep { color: var(--text-muted); flex-shrink: 0; }
</style>
