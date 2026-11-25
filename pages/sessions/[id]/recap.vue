<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)

const { step, steps, completedSteps, goToStep, completeStep, loadRecap } = useRecap(sessionId)

onMounted(() => loadRecap())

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
      <div class="topbar-center">
        <span class="topbar-eyebrow">Session</span>
        <h1 class="topbar-h1">{{ session?.vaultSessionSlug ?? 'Untitled' }}</h1>
      </div>
    </Teleport>

    <RecapStepNav :current-step="step" :steps="steps" :completed-steps="completedSteps" @navigate="goToStep($event as any)" />

    <div class="recap-content">
      <RecapTimelineStep v-if="step === 'timeline'" :session-id="sessionId" />
      <RecapFollowUpInbox v-if="step === 'followups'" :session-id="sessionId" />
      <RecapSummaryStep v-if="step === 'summary'" :session-id="sessionId" />
      <RecapThreadsStep v-if="step === 'threads'" :session-id="sessionId" />
      <RecapWorldStep v-if="step === 'world'" :session-id="sessionId" :completed-steps="completedSteps" />
    </div>

    <div class="recap-footer">
      <button
        v-if="step !== 'timeline'"
        class="nav-btn dim"
        @click="goToStep(steps[steps.indexOf(step) - 1] as any)"
      >
        &lt; {{ steps[steps.indexOf(step) - 1] }}
      </button>
      <span v-else />
      <button
        v-if="step !== 'world'"
        class="nav-btn primary"
        @click="completeAndContinue"
      >
        Complete &amp; next: {{ steps[steps.indexOf(step) + 1] }} &gt;
      </button>
      <button
        v-else
        class="nav-btn primary"
        :disabled="completedSteps.includes('world')"
        @click="completeStep('world')"
      >{{ completedSteps.includes('world') ? 'World step complete' : 'Mark world step complete' }}</button>
    </div>
  </div>
</template>

<style scoped>
.recap-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* Topbar */
.topbar-left {
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
}
.topbar-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1;
}
.topbar-eyebrow {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 3px;
  color: var(--accent);
  opacity: 0.6;
}
.topbar-h1 {
  font-family: var(--font-display);
  font-size: 24px;
  font-weight: 400;
  color: var(--text-primary);
  margin: 0;
  letter-spacing: 0.5px;
}

/* Content */
.recap-content {
  flex: 1;
  overflow-y: auto;
  padding: 20px 28px;
  max-width: 860px;
  width: 100%;
  margin: 0 auto;
}

/* Footer nav */
.recap-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 28px;
  border-top: 1px solid var(--border);
}
.nav-btn {
  font-size: 12px;
  padding: 6px 16px;
  border-radius: var(--radius-md);
  background: none;
  border: none;
  cursor: pointer;
  transition: all var(--transition-fast);
}
.nav-btn.primary {
  background: rgba(208, 152, 92, 0.12);
  color: var(--accent);
}
.nav-btn.primary:hover { background: rgba(208, 152, 92, 0.2); }
.nav-btn.dim { color: var(--text-muted); }
.nav-btn.dim:hover { color: var(--text-secondary); }
</style>
