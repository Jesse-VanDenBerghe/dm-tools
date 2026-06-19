<script setup lang="ts">
const api = useApi()
const { data: sessions, refresh } = await useAsyncData('sessions', () =>
  api.get<Array<{ id: number; vaultSessionSlug: string; phase: string; createdAt: string }>>('/api/sessions')
)

const newSlug = ref('')

async function createSession() {
  if (!newSlug.value.trim()) return
  await api.post('/api/sessions', { vaultSessionSlug: newSlug.value.trim() })
  newSlug.value = ''
  refresh()
}
</script>

<template>
  <div class="sessions-page">
    <Teleport to="#page-title">
      <h1 class="topbar-h1">Sessions</h1>
    </Teleport>

    <div class="create-form">
      <input v-model="newSlug" placeholder="session-005" @keydown.enter="createSession" />
      <button @click="createSession">New Session</button>
    </div>

    <div class="session-list">
      <NuxtLink
        v-for="s in sessions"
        :key="s.id"
        :to="`/sessions/${s.id}/${s.phase}`"
        class="session-card"
      >
        <div class="session-name">{{ s.vaultSessionSlug }}</div>
        <div class="session-phase">{{ s.phase }}</div>
      </NuxtLink>
      <div v-if="!sessions?.length" class="empty-state">
        <span>No sessions yet -- create one above to get started</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sessions-page { padding: 32px; max-width: 800px; }
.topbar-h1 { font-family: var(--font-display); font-size: 20px; font-weight: 400; color: var(--accent); margin: 0; }
.create-form { display: flex; gap: 8px; margin-bottom: 28px; }
.create-form input { flex: 1; }
.create-form button {
  background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent);
  font-weight: 500; padding: 8px 16px;
  transition: border-color var(--transition-fast);
}
.create-form button:hover { border-color: var(--accent); }
.session-list { display: flex; flex-direction: column; gap: 8px; }
.session-card {
  display: flex; justify-content: space-between; align-items: center;
  padding: 14px 18px; background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); text-decoration: none;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.session-card:hover { border-color: var(--border-hover); background: var(--bg-hover); text-decoration: none; }
.session-name { color: var(--text-primary); font-family: var(--font-display); font-weight: 400; }
.session-phase { color: var(--accent); font-size: 11px; text-transform: uppercase; font-weight: 600; letter-spacing: 0.3px; }
.empty-state {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 32px; border: 1px dashed var(--border); border-radius: var(--radius-lg);
  color: var(--text-muted); font-size: 13px;
}
</style>
