<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'

const props = defineProps<{
  sessionId: number
  currentPhase: string
}>()

const api = useApi()
const router = useRouter()

const allPhases = ['prep', 'ready', 'run', 'recap', 'finished'] as const
const phases = computed(() =>
  props.currentPhase === 'finished' ? allPhases : allPhases.slice(0, 4)
)

const startError = ref('')

async function goToPhase(phase: string) {
  if (phase === props.currentPhase) return
  startError.value = ''
  if (phase === 'run') {
    try {
      await api.post(`/api/sessions/${props.sessionId}/start`, {})
    } catch (e: unknown) {
      startError.value = (e as { statusMessage?: string }).statusMessage ?? 'Could not start session'
      return
    }
  } else {
    await api.put(`/api/sessions/${props.sessionId}`, { phase })
  }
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
  <span v-if="startError" class="start-error">{{ startError }}</span>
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
.start-error { font-size: 11px; color: var(--red); margin-left: 8px; }
</style>
