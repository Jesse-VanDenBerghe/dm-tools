<script setup lang="ts">
const api = useApi()
const { data: sessions } = await useAsyncData('sessions', () =>
  api.get<Array<{ id: number; vaultSessionSlug: string; phase: string }>>('/api/sessions')
)
</script>

<template>
  <div class="dashboard">
    <h1>Campaign Dashboard</h1>
    <div class="section">
      <h2>Sessions</h2>
      <div v-if="sessions?.length">
        <NuxtLink
          v-for="s in sessions"
          :key="s.id"
          :to="`/sessions/${s.id}/${s.phase}`"
          class="session-link"
        >
          {{ s.vaultSessionSlug }} -- {{ s.phase }}
        </NuxtLink>
      </div>
      <p v-else class="empty">No sessions yet. Create one to get started.</p>
      <NuxtLink to="/sessions" class="btn">Manage Sessions</NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.dashboard { padding: 32px; max-width: 800px; }
h1 { font-size: 24px; font-weight: 600; margin-bottom: 24px; color: var(--accent); }
h2 { font-size: 16px; font-weight: 600; margin-bottom: 12px; }
.section { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 20px; }
.session-link { display: block; padding: 8px 12px; background: var(--bg-tertiary); border-radius: 6px; margin-bottom: 6px; color: var(--text-primary); font-size: 13px; }
.empty { color: var(--text-muted); font-size: 13px; margin-bottom: 12px; }
.btn { display: inline-block; margin-top: 12px; padding: 8px 16px; background: var(--accent-bg); border: 1px solid var(--accent-border); border-radius: 6px; color: var(--accent); font-size: 13px; }
</style>
