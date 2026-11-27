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
    <h2 class="ui-section-heading">
      Loose ends
      <span class="ui-section-meta">{{ actionable.length ? `${actionable.length} open · decide what carries forward` : 'All handled' }}</span>
    </h2>
    <p v-if="error" class="ui-error">{{ error }}</p>
    <p v-if="!actionable.length" class="ui-help">Every follow-up from this session is handled. Nothing carries forward unless you add it.</p>

    <section v-for="(items, kind) in grouped" :key="kind" class="kind-group">
      <div class="ui-label ui-label-accent">{{ kind }} · {{ items.length }}</div>
      <ul class="ui-list">
        <li v-for="item in items" :key="item.id" class="follow-row">
          <div class="follow-copy">
            <strong>{{ item.content }}</strong>
            <span class="ui-row-meta">{{ item.sceneSlug ? `Scene: ${item.sceneSlug}` : 'Session-wide' }}<template v-if="item.status === 'deferred'"> · pushed to next session</template></span>
          </div>
          <div class="follow-controls">
            <input v-model="resolutionNotes[item.id]" class="ui-underline-input note" placeholder="Add a note (optional)" :aria-label="`Note for ${item.content}`" />
            <div class="follow-actions">
              <button class="ui-text-btn done" @click="transition(item, 'resolved')"><Check :size="12" /> Done</button>
              <button class="ui-text-btn" @click="transition(item, 'world')"><Globe2 :size="12" /> World</button>
              <button class="ui-text-btn" @click="transition(item, 'deferred')"><Clock3 :size="12" /> Next session</button>
              <span class="thread-target">
                <select v-model="selectedThreads[item.id]" class="thread-select" :aria-label="`Thread for ${item.content}`">
                  <option :value="undefined">New thread</option>
                  <option v-for="thread in threads" :key="thread.id" :value="thread.id">{{ thread.title }}</option>
                </select>
                <button class="ui-text-btn" @click="transition(item, 'thread')"><GitBranch :size="12" /> To thread</button>
              </span>
            </div>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
/* follow-up-only pieces; shared looks live in assets/css/ui.css */
.follow-up-inbox { display: flex; flex-direction: column; gap: 10px; }
.kind-group { display: flex; flex-direction: column; gap: 4px; margin-top: 12px; }
.follow-row {
  position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 10px 32px;
  align-items: start; padding: 14px 8px;
}
.follow-row::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 1px; background: linear-gradient(90deg, var(--accent-line), transparent 80%); }
.follow-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.follow-copy strong { font-family: var(--font-display); font-size: 16px; font-weight: 400; color: var(--text-primary); }
.follow-controls { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.follow-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; }
.follow-actions .ui-text-btn { font-size: 12px; }
.done { color: var(--green); }
.thread-target { display: inline-flex; align-items: center; gap: 8px; }
.thread-select { background: none; border: none; border-bottom: 1px solid var(--border); border-radius: 0; padding: 2px 0; font-size: 12px; color: var(--accent); cursor: pointer; }
@media (max-width: 900px) {
  .follow-row { grid-template-columns: minmax(0, 1fr); }
}
</style>
