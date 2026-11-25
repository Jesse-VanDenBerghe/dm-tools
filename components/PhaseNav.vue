<script setup lang="ts">
import type { Session } from '~/server/utils/db'

const props = defineProps<{
  sessionId: number
  currentPhase: string
}>()

const api = useApi()
const router = useRouter()
const { data: cachedSession } = useNuxtData<Session>(`session-${props.sessionId}`)
const busy = ref(false)
const error = ref('')
const returningToPrep = ref(false)

const phaseLabel = computed(() => props.currentPhase === 'ready' ? 'Prep complete' : props.currentPhase)
const nextAction = computed(() => {
  if (props.currentPhase === 'prep' || props.currentPhase === 'ready') return { label: 'Start session', phase: 'run' }
  if (props.currentPhase === 'run') return { label: 'Begin recap', phase: 'recap' }
  return null
})

async function advance() {
  const action = nextAction.value
  if (!action || busy.value || returningToPrep.value) return
  busy.value = true
  error.value = ''
  try {
    if (action.phase === 'run') {
      cachedSession.value = await api.post<Session>(`/api/sessions/${props.sessionId}/start`, {})
    } else {
      cachedSession.value = await api.put<Session>(`/api/sessions/${props.sessionId}`, { phase: action.phase })
    }

    await router.push(`/sessions/${props.sessionId}/${action.phase}`)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not advance the session'
  } finally {
    busy.value = false
  }
}

async function returnedToPrep() {
  returningToPrep.value = false
  await router.push(`/sessions/${props.sessionId}/prep`)
}
</script>

<template>
  <div class="phase-control">
    <span class="phase-label">{{ phaseLabel }}</span>
    <button v-if="currentPhase === 'run'" :disabled="busy || returningToPrep" @click="returningToPrep = true">Back to prep</button>
    <button v-if="nextAction" :disabled="busy || returningToPrep" @click="advance">{{ busy ? 'Working…' : nextAction.label }}</button>
    <span v-if="error" class="phase-error">{{ error }}</span>
    <ReturnToPrepDialog v-if="returningToPrep" :session-id="sessionId" @cancel="returningToPrep = false" @returned="returnedToPrep" />
  </div>
</template>

<style scoped>
.phase-control { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.phase-label { color: var(--text-muted); font-size: 9px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.5px; }
button { padding: 4px 9px; border: 1px solid var(--accent-border); background: var(--accent-bg); color: var(--accent); font-size: 9px; }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.phase-error { max-width: 220px; color: var(--red); font-size: 9px; }
</style>
