<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<{ title?: string | null; sessionNumber?: number | null; vaultSessionSlug?: string }>(`/api/sessions/${sessionId}`)
)

const { step, steps, completedSteps, goToStep, completeStep, loadRecap } = useRecap(sessionId)

onMounted(() => loadRecap())

const STEP_LABELS: Record<string, string> = { timeline: 'Timeline', followups: 'Follow-ups', summary: 'Summary', threads: 'Threads', scenes: 'Scenes', world: 'World' }
const eyebrow = computed(() => [session.value?.sessionNumber ? `Session ${session.value.sessionNumber}` : '', 'Recap'].filter(Boolean).join(' · '))
const stats = computed(() => `Step ${steps.indexOf(step.value) + 1} of ${steps.length} · ${completedSteps.value.length} done`)

async function completeAndContinue() {
  await completeStep(step.value)
  const next = steps[steps.indexOf(step.value) + 1]
  if (next) goToStep(next)
}
</script>

<template>
  <div class="recap-page">
    <Teleport to="#page-title">
      <div class="topbar-left">
        <PhaseNav :session-id="sessionId" current-phase="recap" />
      </div>
    </Teleport>

    <div class="recap-content ui-page">
      <PageHero :eyebrow="eyebrow" :title="session?.title || session?.vaultSessionSlug || 'Untitled session'" :stats="stats">
        <RecapStepNav :current-step="step" :steps="steps" :completed-steps="completedSteps" @navigate="goToStep($event as any)" />
      </PageHero>

      <RecapTimelineStep v-if="step === 'timeline'" :session-id="sessionId" />
      <RecapFollowUpInbox v-if="step === 'followups'" :session-id="sessionId" />
      <RecapSummaryStep v-if="step === 'summary'" :session-id="sessionId" />
      <RecapThreadsStep v-if="step === 'threads'" :session-id="sessionId" />
      <RecapScenesStep v-if="step === 'scenes'" :session-id="sessionId" />
      <RecapWorldStep v-if="step === 'world'" :session-id="sessionId" :completed-steps="completedSteps" />
    </div>

    <div class="recap-footer">
      <button v-if="step !== 'timeline'" class="ui-text-btn" @click="goToStep(steps[steps.indexOf(step) - 1] as any)">
        ← {{ STEP_LABELS[steps[steps.indexOf(step) - 1]!] }}
      </button>
      <span v-else />
      <button v-if="step !== 'world'" class="ui-btn-outline" @click="completeAndContinue">
        Complete · next: {{ STEP_LABELS[steps[steps.indexOf(step) + 1]!] }} →
      </button>
      <button v-else class="ui-btn-outline" :disabled="completedSteps.includes('world')" @click="completeStep('world')">
        {{ completedSteps.includes('world') ? 'World step complete' : 'Mark world step complete' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
/* recap frame: scrolling content with a fixed footer; shared looks live in assets/css/ui.css */
.recap-page { display: flex; flex-direction: column; height: 100%; }
.topbar-left { position: absolute; left: 20px; top: 50%; transform: translateY(-50%); }
.recap-content { flex: 1; overflow-y: auto; }
.recap-footer {
  position: relative; display: flex; justify-content: space-between; align-items: center; padding: 10px 32px;
}
.recap-footer::before {
  content: ''; position: absolute; top: 0; left: 32px; right: 32px; height: 1px;
  background: linear-gradient(90deg, var(--accent-line), transparent 80%);
}
</style>
