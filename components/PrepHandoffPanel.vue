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
    <h2 class="ui-section-heading">
      Carry-over
      <span class="ui-section-meta">{{ actionable.length + state.watchItems.length }} open from earlier sessions</span>
    </h2>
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
.handoff-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.handoff-column { display: flex; flex-direction: column; gap: 5px; }
h3 { display: flex; align-items: center; gap: 5px; margin: 0 0 4px; color: var(--accent); font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; font-weight: 400; }
.handoff-row { position: relative; display: flex; align-items: center; gap: 8px; min-width: 0; padding: 8px 0; font-size: 13px; }
.handoff-row::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 1px; background: linear-gradient(90deg, var(--accent-line), transparent 80%); }
.kind { color: var(--text-muted); font-size: 10px; text-transform: uppercase; letter-spacing: 1px; min-width: 60px; }
.copy { color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
.context { color: var(--text-muted); font-size: 11px; white-space: nowrap; }
.deferred { display: inline-flex; gap: 3px; align-items: center; color: var(--purple); font-size: 11px; }
button { border: none; background: none; color: var(--green); cursor: pointer; padding: 2px; opacity: .65; }
button:hover { opacity: 1; }
.error { color: var(--red); font-size: 11px; }
@media (max-width: 760px) { .handoff-grid { grid-template-columns: 1fr; } }
</style>
