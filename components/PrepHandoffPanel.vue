<script setup lang="ts">
import { Check, Clock3, Eye, Flag } from '@lucide/vue'

const props = defineProps<{ sessionId: number }>()
const { state, refresh, setFollowUpStatus, resolveWatchItem } = useDaggerheartAssist(props.sessionId)
const error = ref('')

onMounted(async () => {
  try {
    await refresh(true)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not load session handoff'
  }
})

const actionable = computed(() => state.value.followUps.filter(f => f.status === 'open' || f.status === 'deferred'))
</script>

<template>
  <section v-if="actionable.length || state.watchItems.length || error" class="handoff-panel">
    <header>
      <div>
        <span class="handoff-kicker">From earlier sessions</span>
        <h2>Carry-over</h2>
      </div>
      <span>{{ actionable.length + state.watchItems.length }} open</span>
    </header>
    <p v-if="error" class="error">{{ error }}</p>
    <div class="handoff-grid">
      <div v-if="actionable.length" class="handoff-column">
        <h3><Flag :size="11" /> Follow-ups</h3>
        <div v-for="item in actionable" :key="item.id" class="handoff-row">
          <span class="kind">{{ item.kind }}</span>
          <span class="copy">{{ item.content }}</span>
          <span class="context">S{{ item.sessionId }}<template v-if="item.sceneSlug"> · {{ item.sceneSlug }}</template></span>
          <span v-if="item.status === 'deferred'" class="deferred"><Clock3 :size="9" /> deferred</span>
          <button title="Resolve" @click="setFollowUpStatus(item.id, 'resolved')"><Check :size="11" /></button>
        </div>
      </div>
      <div v-if="state.watchItems.length" class="handoff-column">
        <h3><Eye :size="11" /> Watch items</h3>
        <div v-for="item in state.watchItems" :key="item.id" class="handoff-row">
          <span class="kind">{{ item.kind }}</span>
          <span class="copy">{{ item.label }}</span>
          <span v-if="item.sourceSessionId" class="context">S{{ item.sourceSessionId }}</span>
          <button title="Clear" @click="resolveWatchItem(item.id)"><Check :size="11" /></button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.handoff-panel {
  border-top: 1px solid rgba(200, 80, 96, .35);
  border-bottom: 1px solid var(--border);
  padding: 12px 2px;
}
header { display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; margin-bottom: 10px; }
.handoff-kicker, header > span { color: var(--red); font-size: 8px; text-transform: uppercase; letter-spacing: 1.4px; }
h2 { margin: 1px 0 0; font-family: var(--font-display); font-size: 18px; font-weight: 400; color: var(--text-primary); }
.handoff-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.handoff-column { display: flex; flex-direction: column; gap: 5px; }
h3 { display: flex; align-items: center; gap: 5px; margin: 0 0 2px; color: var(--accent); font-size: 9px; text-transform: uppercase; letter-spacing: 1px; }
.handoff-row { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 24px; padding: 3px 5px; font-size: 11px; background: rgba(255, 255, 255, .012); }
.kind { color: var(--text-muted); font-size: 8px; text-transform: uppercase; min-width: 52px; }
.copy { color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
.context { color: var(--text-muted); font-size: 8px; white-space: nowrap; }
.deferred { display: inline-flex; gap: 3px; align-items: center; color: var(--purple); font-size: 8px; }
button { border: none; background: none; color: var(--green); cursor: pointer; padding: 2px; opacity: .65; }
button:hover { opacity: 1; }
.error { color: var(--red); font-size: 11px; }
@media (max-width: 760px) { .handoff-grid { grid-template-columns: 1fr; } }
</style>
