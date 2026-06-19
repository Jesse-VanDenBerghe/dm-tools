<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)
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

    <div class="placeholder-section">
      <h2>Session Summary</h2>
      <p class="placeholder">Write or edit a session summary. AI generation coming in a future update.</p>
    </div>

    <div class="placeholder-section">
      <h2>World State Updates</h2>
      <p class="placeholder">Review entities referenced during play and update their states.</p>
    </div>

    <div class="placeholder-section">
      <h2>Thread Management</h2>
      <p class="placeholder">Resolve completed threads, flag new ones for next session.</p>
    </div>

    <div class="placeholder-section">
      <h2>Save to Vault</h2>
      <p class="placeholder">Save the session record to the Obsidian vault.</p>
    </div>
  </div>
</template>

<style scoped>
.recap-page { padding: 28px; max-width: 860px; display: flex; flex-direction: column; gap: 14px; }
.topbar-left { position: absolute; left: 20px; top: 50%; transform: translateY(-50%); }
.topbar-center { display: flex; flex-direction: column; align-items: center; flex: 1; }
.topbar-eyebrow { font-size: 9px; text-transform: uppercase; letter-spacing: 3px; color: var(--accent); opacity: 0.6; }
.topbar-h1 { font-family: var(--font-display); font-size: 24px; font-weight: 400; color: var(--text-primary); margin: 0; letter-spacing: 0.5px; }
.placeholder-section {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 22px;
}
.placeholder-section h2 {
  font-family: var(--font-display); font-size: 16px; font-weight: 400;
  color: var(--accent); margin-bottom: 8px;
}
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
</style>
