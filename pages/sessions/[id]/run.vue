<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)

</script>

<template>
  <div class="run-page">
    <div class="phase-header">
      <div>
        <h1>{{ session?.vaultSessionSlug }}</h1>
        <PhaseNav :session-id="sessionId" current-phase="run" />
      </div>
    </div>

    <div class="run-layout">
      <div class="run-main">
        <div class="placeholder-section">
          <h2>Scene Toolkit</h2>
          <p class="placeholder">Your prepared scenes as a toolkit. Activate, skip, or improvise.</p>
        </div>
      </div>

      <div class="run-panel">
        <div class="placeholder-section">
          <h2>Timeline</h2>
          <p class="placeholder">Quick-capture buttons and event timeline.</p>
        </div>

        <div class="placeholder-section">
          <h2>Combat</h2>
          <p class="placeholder">Initiative tracker, HP, conditions.</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.run-page { padding: 28px; height: 100%; display: flex; flex-direction: column; }
.phase-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
h1 { font-family: var(--font-display); font-size: 20px; font-weight: 400; margin-bottom: 6px; }
.run-layout { display: flex; gap: 16px; flex: 1; min-height: 0; }
.run-main { flex: 1; overflow-y: auto; }
.run-panel { width: 320px; flex-shrink: 0; display: flex; flex-direction: column; gap: 14px; }
.placeholder-section {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 22px;
}
.placeholder-section h2 { font-size: 14px; font-weight: 600; margin-bottom: 8px; color: var(--text-primary); }
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
</style>
