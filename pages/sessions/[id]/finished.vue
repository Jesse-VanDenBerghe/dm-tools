<script setup lang="ts">
import { CheckCircle } from '@lucide/vue'
import type { TimelineEvent } from '~/server/utils/db'

const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)

const recap = ref<{ playerRecap: string | null; stateSnapshot: string | null }>({ playerRecap: null, stateSnapshot: null })
const events = ref<TimelineEvent[]>([])

onMounted(async () => {
  const [recapData, timelineData] = await Promise.all([
    api.get<{ playerRecap: string | null; stateSnapshot: string | null }>(`/api/sessions/${sessionId}/recap`),
    api.get<TimelineEvent[]>(`/api/sessions/${sessionId}/timeline`),
  ])
  recap.value = recapData
  events.value = timelineData.filter(e => !e.deleted)
})

function formatTime(dateStr: string): string {
  const d = new Date(dateStr + 'Z')
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div class="finished-page">
    <Teleport to="#page-title">
      <div class="topbar-left">
        <PhaseNav :session-id="sessionId" current-phase="finished" />
      </div>
      <div class="topbar-center">
        <span class="topbar-eyebrow">Session</span>
        <h1 class="topbar-h1">{{ session?.vaultSessionSlug ?? 'Untitled' }}</h1>
      </div>
    </Teleport>

    <div class="finished-content">
      <div class="finished-badge">
        <CheckCircle :size="14" />
        Session Complete
      </div>

      <div v-if="recap.playerRecap" class="section">
        <div class="section-label">Player Recap</div>
        <div class="section-body prose">{{ recap.playerRecap }}</div>
      </div>

      <div v-if="recap.stateSnapshot" class="section">
        <div class="section-label">State Snapshot</div>
        <div class="section-body prose">{{ recap.stateSnapshot }}</div>
      </div>

      <div v-if="events.length > 0" class="section">
        <div class="section-label">Timeline</div>
        <div class="timeline-list">
          <div v-for="ev in events" :key="ev.id" class="tl-row">
            <span class="tl-time">{{ formatTime(ev.createdAt) }}</span>
            <span class="tl-content">{{ ev.editedContent ?? ev.content }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.finished-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.topbar-left {
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
}
.topbar-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1;
}
.topbar-eyebrow {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 3px;
  color: var(--accent);
  opacity: 0.6;
}
.topbar-h1 {
  font-family: var(--font-display);
  font-size: 24px;
  font-weight: 400;
  color: var(--text-primary);
  margin: 0;
  letter-spacing: 0.5px;
}

.finished-content {
  flex: 1;
  overflow-y: auto;
  padding: 20px 28px;
  max-width: 860px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.finished-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--green);
  font-weight: 600;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-label {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--accent);
  font-weight: 600;
}

.section-body {
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-secondary);
  white-space: pre-wrap;
}

.timeline-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tl-row {
  display: flex;
  gap: 10px;
  align-items: baseline;
}

.tl-time {
  font-size: 10px;
  color: var(--text-muted);
  min-width: 42px;
  flex-shrink: 0;
}

.tl-content {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
}
</style>
