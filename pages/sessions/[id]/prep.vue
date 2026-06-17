<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)

async function startSession() {
  await api.put(`/api/sessions/${sessionId}`, { phase: 'run' })
  navigateTo(`/sessions/${sessionId}/run`)
}
</script>

<template>
  <div class="prep-page">
    <div class="phase-header">
      <div>
        <h1>{{ session?.vaultSessionSlug }}</h1>
        <span class="phase-badge prep">Prep</span>
      </div>
      <button class="start-btn" @click="startSession">Start Session &rarr;</button>
    </div>

    <div class="placeholder-section">
      <h2>Last Session Recap</h2>
      <p class="placeholder">Previous session summary will appear here.</p>
    </div>

    <div class="placeholder-section">
      <h2>Open Threads</h2>
      <p class="placeholder">Plot threads carried from previous sessions.</p>
    </div>

    <div class="placeholder-section">
      <h2>Prepared Situations</h2>
      <p class="placeholder">Sandbox-friendly situation cards. Create and link entities.</p>
    </div>

    <div class="placeholder-section ai-placeholder">
      <h2>AI Generation</h2>
      <p class="placeholder">AI-powered content generation -- coming in a future update.</p>
    </div>
  </div>
</template>

<style scoped>
.prep-page { padding: 28px; max-width: 860px; }
.phase-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; }
h1 { font-size: 20px; font-weight: 700; margin-bottom: 6px; }
.phase-badge {
  font-size: 10px; text-transform: uppercase; padding: 3px 10px;
  border-radius: 10px; font-weight: 600; letter-spacing: 0.5px;
  display: inline-block;
}
.phase-badge.prep { background: var(--accent-bg); color: var(--accent); border: 1px solid var(--accent-border); }
.start-btn {
  background: var(--accent-bg); border: 1px solid var(--accent-border); color: var(--accent);
  padding: 9px 22px; border-radius: var(--radius-md); font-weight: 500;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.start-btn:hover { border-color: var(--accent); }
.placeholder-section {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 22px; margin-bottom: 14px;
}
.placeholder-section h2 { font-size: 14px; font-weight: 600; margin-bottom: 8px; color: var(--text-primary); }
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
.ai-placeholder { border-style: dashed; opacity: 0.5; }
</style>
