<script setup lang="ts">
import { Check, Clock3, Globe2, GitBranch } from '@lucide/vue'
import type { FollowUp } from '~/types/daggerheart'

const props = defineProps<{ sessionId: number }>()
const api = useApi()
const { state, refresh, setFollowUpStatus } = useDaggerheartAssist(props.sessionId)
const threads = ref<Array<{ id: number; title: string }>>([])
const selectedThreads = ref<Record<number, number | '' | undefined>>({})
const resolutionNotes = ref<Record<number, string>>({})
const error = ref('')

onMounted(async () => {
  try {
    await Promise.all([
      refresh(),
      api.get<Array<{ id: number; title: string }>>('/api/threads?status=active').then(value => { threads.value = value }),
    ])
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not load follow-ups'
  }
})

const actionable = computed(() => state.value.followUps.filter(f => f.status === 'open' || f.status === 'deferred'))
const grouped = computed(() => {
  const groups: Record<string, FollowUp[]> = {}
  for (const item of actionable.value) (groups[item.kind] ??= []).push(item)
  return groups
})

async function transition(item: FollowUp, status: 'resolved' | 'thread' | 'world' | 'deferred') {
  error.value = ''
  try {
    await setFollowUpStatus(item.id, status, {
      threadId: selectedThreads.value[item.id] || undefined,
      resolutionNote: resolutionNotes.value[item.id] || undefined,
    })
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Follow-up update failed'
  }
}
</script>

<template>
  <div class="follow-up-inbox">
    <header>
      <div>
        <span class="eyebrow">Session handoff</span>
        <h2>Loose ends</h2>
        <p>Decide what carries forward.</p>
      </div>
      <span class="inbox-count">{{ actionable.length }} open</span>
    </header>
    <p v-if="error" class="error">{{ error }}</p>
    <div v-if="!actionable.length" class="empty">All follow-ups from this session are handled.</div>
    <section v-for="(items, kind) in grouped" :key="kind">
      <h3>{{ kind }} <span>{{ items.length }}</span></h3>
      <article v-for="item in items" :key="item.id" class="follow-card">
        <div class="follow-copy">
          <strong>{{ item.content }}</strong>
          <span>{{ item.sceneSlug ? `Scene: ${item.sceneSlug}` : 'Session-wide' }} · {{ item.status }}</span>
        </div>
        <div class="follow-actions">
          <button class="resolved" @click="transition(item, 'resolved')"><Check :size="11" /> Done</button>
          <button @click="transition(item, 'world')"><Globe2 :size="11" /> World</button>
          <button @click="transition(item, 'deferred')"><Clock3 :size="11" /> Next session</button>
        </div>
        <input v-model="resolutionNotes[item.id]" class="resolution-note" placeholder="Add a note (optional)" />
        <div class="thread-target">
          <select v-model="selectedThreads[item.id]">
            <option :value="undefined">New thread</option>
            <option v-for="thread in threads" :key="thread.id" :value="thread.id">{{ thread.title }}</option>
          </select>
          <button @click="transition(item, 'thread')"><GitBranch :size="11" /> Send to thread</button>
        </div>
      </article>
    </section>
  </div>
</template>

<style scoped>
.follow-up-inbox { display: flex; flex-direction: column; gap: 16px; }
header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 12px; border-bottom: 1px solid var(--border); }
.eyebrow { color: var(--accent); font-size: 8px; text-transform: uppercase; letter-spacing: 1.5px; }
h2 { margin: 1px 0 0; color: var(--text-primary); font-family: var(--font-display); font-size: 22px; font-weight: 400; }
header p { margin: 4px 0 0; color: var(--text-muted); font-size: 11px; }
.inbox-count { color: var(--red); font-size: 10px; text-transform: uppercase; letter-spacing: 1px; }
section { display: flex; flex-direction: column; gap: 7px; }
h3 { margin: 0; color: var(--text-muted); font-size: 9px; text-transform: uppercase; letter-spacing: 1.3px; }
h3 span { margin-left: 4px; color: var(--accent); }
.follow-card {
  display: grid; grid-template-columns: minmax(220px, 1fr) auto;
  gap: 8px 14px; align-items: center; padding: 11px 2px;
  border-bottom: 1px solid var(--border);
}
.follow-copy { display: flex; flex-direction: column; gap: 3px; }
.follow-copy strong { color: var(--text-primary); font-size: 12px; font-weight: 500; }
.follow-copy span { color: var(--text-muted); font-size: 9px; }
input, select {
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: var(--radius-sm);
  color: var(--text-primary); font: inherit; font-size: 10px; padding: 5px 7px; min-width: 0;
}
.resolution-note { grid-column: 1; }
.thread-target { grid-column: 2; display: flex; gap: 4px; }
.thread-target select { flex: 1; }
.follow-actions { display: flex; justify-content: flex-end; gap: 5px; }
button {
  display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--border);
  background: none; color: var(--text-secondary); border-radius: var(--radius-sm);
  padding: 4px 7px; font: inherit; font-size: 10px; cursor: pointer;
}
button:hover { color: var(--accent); border-color: var(--accent); }
button.resolved { color: var(--green); border-color: rgba(80, 138, 112, .35); }
.empty { padding: 36px 0; text-align: center; color: var(--text-muted); font-size: 12px; border-bottom: 1px solid var(--border); }
.error { color: var(--red); font-size: 11px; }
@media (max-width: 760px) {
  .follow-card { grid-template-columns: 1fr; }
  .follow-actions, .resolution-note, .thread-target { grid-column: 1; justify-content: flex-start; flex-wrap: wrap; }
}
</style>
