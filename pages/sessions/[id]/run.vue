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
    <Teleport to="#page-title">
      <div class="topbar-left">
        <PhaseNav :session-id="sessionId" current-phase="run" />
      </div>
      <div class="topbar-center">
        <span class="topbar-eyebrow">Session</span>
        <h1 class="topbar-h1">{{ session?.vaultSessionSlug ?? 'Untitled' }}</h1>
      </div>
    </Teleport>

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
.topbar-left { position: absolute; left: 20px; top: 50%; transform: translateY(-50%); }
.topbar-center { display: flex; flex-direction: column; align-items: center; flex: 1; }
.topbar-eyebrow { font-size: 9px; text-transform: uppercase; letter-spacing: 3px; color: var(--accent); opacity: 0.6; }
.topbar-h1 { font-family: var(--font-display); font-size: 24px; font-weight: 400; color: var(--text-primary); margin: 0; letter-spacing: 0.5px; }
.run-layout { display: flex; gap: 16px; flex: 1; min-height: 0; }
.run-main { flex: 1; overflow-y: auto; }
.run-panel { width: 320px; flex-shrink: 0; display: flex; flex-direction: column; gap: 14px; }
.placeholder-section {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 22px;
}
.placeholder-section h2 {
  font-family: var(--font-display); font-size: 16px; font-weight: 400;
  color: var(--accent); margin-bottom: 8px; padding-top: 0;
}
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
</style>
