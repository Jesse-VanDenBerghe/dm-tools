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
    <h1>Sessions</h1>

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
      <p v-if="!sessions?.length" class="empty">No sessions yet.</p>
    </div>
  </div>
</template>

<style scoped>
.sessions-page { padding: 32px; max-width: 800px; }
h1 { font-size: 24px; font-weight: 600; margin-bottom: 24px; color: var(--accent); }
.create-form { display: flex; gap: 8px; margin-bottom: 24px; }
.create-form input { flex: 1; }
.create-form button { background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent); }
.session-list { display: flex; flex-direction: column; gap: 8px; }
.session-card { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; text-decoration: none; }
.session-card:hover { border-color: var(--accent); }
.session-name { color: var(--text-primary); font-weight: 600; }
.session-phase { color: var(--accent); font-size: 12px; text-transform: uppercase; }
.empty { color: var(--text-muted); }
</style>
