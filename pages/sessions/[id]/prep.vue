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
.prep-page { padding: 24px; max-width: 900px; }
.phase-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
h1 { font-size: 20px; font-weight: 600; margin-bottom: 4px; }
.phase-badge { font-size: 11px; text-transform: uppercase; padding: 2px 10px; border-radius: 10px; }
.phase-badge.prep { background: var(--accent-bg); color: var(--accent); }
.start-btn { background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent); padding: 8px 20px; }
.placeholder-section { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 20px; margin-bottom: 16px; }
.placeholder-section h2 { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
.ai-placeholder { border-style: dashed; opacity: 0.6; }
</style>
