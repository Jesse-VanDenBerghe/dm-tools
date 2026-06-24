<script setup lang="ts">
import { BookOpen, ArrowRight } from '@lucide/vue'

const api = useApi()
const { data: sessions } = await useAsyncData('sessions', () =>
  api.get<Array<{ id: number; vaultSessionSlug: string; phase: string }>>('/api/sessions')
)

const phaseColors: Record<string, string> = {
  prep: 'var(--accent)',
  ready: 'var(--accent)',
  run: 'var(--red)',
  recap: 'var(--purple)',
}
</script>

<template>
  <div class="dashboard">
    <Teleport to="#page-title">
      <h1 class="topbar-h1">Campaign Dashboard</h1>
    </Teleport>
    <div class="dashboard-inner">
      <div class="section">
        <div class="section-header">
          <BookOpen :size="16" class="section-icon" />
          <h2>Sessions</h2>
        </div>
        <div v-if="sessions?.length" class="session-list">
          <NuxtLink
            v-for="s in sessions"
            :key="s.id"
            :to="`/sessions/${s.id}/${s.phase === 'ready' ? 'prep' : s.phase}`"
            class="session-link"
          >
            <span class="session-name">{{ s.vaultSessionSlug }}</span>
            <span class="session-meta">
              <span class="session-phase" :style="{ color: phaseColors[s.phase] ?? 'var(--text-secondary)' }">{{ s.phase }}</span>
              <ArrowRight :size="14" class="session-arrow" />
            </span>
          </NuxtLink>
        </div>
        <p v-else class="empty">No sessions yet. Create one to get started.</p>
        <NuxtLink to="/sessions" class="btn">Manage Sessions</NuxtLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dashboard { padding: 32px; }
.dashboard-inner { max-width: 800px; }
.topbar-h1 { font-family: var(--font-display); font-size: 20px; font-weight: 400; color: var(--accent); margin: 0; }
.section {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 24px;
}
.section-header {
  display: flex; align-items: center; gap: 8px; margin-bottom: 16px;
  padding-top: 0;
}
.section-icon { color: var(--accent); opacity: 0.6; }
h2 { font-family: var(--font-display); font-size: 16px; font-weight: 400; color: var(--accent); }
.session-list { display: flex; flex-direction: column; gap: 6px; }
.session-link {
  display: flex; justify-content: space-between; align-items: center;
  padding: 10px 14px; background: var(--bg-tertiary); border: 1px solid transparent;
  border-radius: var(--radius-md); color: var(--text-primary); font-size: 13px;
  text-decoration: none; transition: border-color var(--transition-fast), background var(--transition-fast);
}
.session-link:hover { border-color: var(--border-hover); background: var(--bg-hover); text-decoration: none; }
.session-name { font-family: var(--font-display); font-weight: 400; }
.session-meta { display: flex; align-items: center; gap: 10px; }
.session-phase { font-size: 11px; text-transform: uppercase; font-weight: 600; letter-spacing: 0.3px; }
.session-arrow { color: var(--text-muted); transition: transform var(--transition-fast); }
.session-link:hover .session-arrow { transform: translateX(2px); color: var(--text-secondary); }
.empty { color: var(--text-muted); font-size: 13px; margin-bottom: 12px; }
.btn {
  display: inline-flex; align-items: center; margin-top: 16px; padding: 8px 16px;
  background: var(--accent-bg); border: 1px solid var(--accent-border); border-radius: var(--radius-md);
  color: var(--accent); font-size: 13px; font-weight: 500; text-decoration: none;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.btn:hover { border-color: var(--accent); text-decoration: none; }
</style>
