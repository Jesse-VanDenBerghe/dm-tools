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
.run-page { padding: 24px; height: 100%; display: flex; flex-direction: column; }
.phase-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; }
h1 { font-size: 20px; font-weight: 600; margin-bottom: 4px; }
.phase-badge { font-size: 11px; text-transform: uppercase; padding: 2px 10px; border-radius: 10px; }
.phase-badge.run { background: var(--red-bg); color: var(--red); }
.end-btn { background: var(--red-bg); border-color: #3a2828; color: var(--red); padding: 8px 20px; }
.run-layout { display: flex; gap: 16px; flex: 1; min-height: 0; }
.run-main { flex: 1; overflow-y: auto; }
.run-panel { width: 300px; flex-shrink: 0; display: flex; flex-direction: column; gap: 16px; }
.placeholder-section { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 20px; }
.placeholder-section h2 { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
</style>
