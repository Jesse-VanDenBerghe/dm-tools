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
    <!-- on run the header already says Live -->
    <span v-if="currentPhase !== 'run'" class="phase-label ui-label ui-label-accent">{{ phaseLabel }}</span>
    <button v-if="currentPhase === 'run'" type="button" class="ui-text-btn" :disabled="busy || returningToPrep" @click="returningToPrep = true">Back to prep</button>
    <button v-if="nextAction" type="button" class="ui-btn-outline" :disabled="busy || returningToPrep" @click="advance">{{ busy ? 'Working…' : nextAction.label }}</button>
    <span v-if="error" class="phase-error ui-error">{{ error }}</span>
    <ReturnToPrepDialog v-if="returningToPrep" :session-id="sessionId" @cancel="returningToPrep = false" @returned="returnedToPrep" />
  </div>
</template>

<style scoped>
.phase-control { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.phase-label { font-size: 11px; letter-spacing: 2px; }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
