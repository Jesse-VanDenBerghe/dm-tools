<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)

async function endSession() {
  await api.put(`/api/sessions/${sessionId}`, { phase: 'recap' })
  navigateTo(`/sessions/${sessionId}/recap`)
}
</script>

<template>
  <div class="run-page">
    <div class="phase-header">
      <div>
        <h1>{{ session?.vaultSessionSlug }}</h1>
        <span class="phase-badge run">Running</span>
      </div>
      <button class="end-btn" @click="endSession">End Session &rarr; Recap</button>
    </div>

    <div class="run-layout">
      <div class="run-main">
        <div class="placeholder-section">
          <h2>Situation Toolkit</h2>
          <p class="placeholder">Your prepared situations as a toolkit. Activate, skip, or improvise.</p>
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
h1 { font-size: 20px; font-weight: 700; margin-bottom: 6px; }
.phase-badge {
  font-size: 10px; text-transform: uppercase; padding: 3px 10px;
  border-radius: 10px; font-weight: 600; letter-spacing: 0.5px;
  display: inline-block;
}
.phase-badge.run { background: var(--red-bg); color: var(--red); border: 1px solid #3a2828; }
.end-btn {
  background: var(--red-bg); border: 1px solid #3a2828; color: var(--red);
  padding: 9px 22px; border-radius: var(--radius-md); font-weight: 500;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.end-btn:hover { border-color: var(--red); }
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
