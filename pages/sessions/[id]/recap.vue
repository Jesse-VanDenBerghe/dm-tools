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
    <div class="phase-header">
      <div>
        <h1>{{ session?.vaultSessionSlug }}</h1>
        <span class="phase-badge recap">Recap</span>
      </div>
      <NuxtLink :to="`/sessions/${sessionId}/prep`" class="next-btn">Next Session Prep &rarr;</NuxtLink>
    </div>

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
.recap-page { padding: 28px; max-width: 860px; }
.phase-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; }
h1 { font-size: 20px; font-weight: 700; margin-bottom: 6px; }
.phase-badge {
  font-size: 10px; text-transform: uppercase; padding: 3px 10px;
  border-radius: 10px; font-weight: 600; letter-spacing: 0.5px;
  display: inline-block;
}
.phase-badge.recap { background: var(--purple-bg); color: var(--purple); border: 1px solid #2a2238; }
.next-btn {
  background: var(--accent-bg); border: 1px solid var(--accent-border); color: var(--accent);
  padding: 9px 22px; border-radius: var(--radius-md); font-size: 13px; font-weight: 500;
  display: inline-block; text-decoration: none;
  transition: border-color var(--transition-fast);
}
.next-btn:hover { border-color: var(--accent); text-decoration: none; }
.placeholder-section {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 22px; margin-bottom: 14px;
}
.placeholder-section h2 { font-size: 14px; font-weight: 600; margin-bottom: 8px; color: var(--text-primary); }
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
</style>
