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
        <span class="handoff-kicker">Carry forward</span>
        <h2>Things the table should not lose</h2>
      </div>
      <span>{{ actionable.length + state.watchItems.length }} pinned</span>
    </header>
    <p v-if="error" class="error">{{ error }}</p>
    <div class="handoff-grid">
      <div v-if="actionable.length" class="handoff-column">
        <h3><Flag :size="11" /> Open follow-ups</h3>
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
  border: 1px solid rgba(200, 80, 96, .28);
  border-left: 3px solid var(--red);
  border-radius: var(--radius-md);
  background: linear-gradient(100deg, rgba(200, 80, 96, .055), rgba(208, 152, 92, .025));
  padding: 14px 16px;
}
header { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-bottom: 12px; }
.handoff-kicker, header > span { color: var(--red); font-size: 8px; text-transform: uppercase; letter-spacing: 1.4px; }
h2 { margin: 3px 0 0; font-family: var(--font-display); font-size: 17px; font-weight: 400; color: var(--text-primary); }
.handoff-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.handoff-column { display: flex; flex-direction: column; gap: 5px; }
h3 { display: flex; align-items: center; gap: 5px; margin: 0 0 2px; color: var(--accent); font-size: 9px; text-transform: uppercase; letter-spacing: 1px; }
.handoff-row { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 11px; }
.kind { color: var(--text-muted); font-size: 8px; text-transform: uppercase; min-width: 52px; }
.copy { color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
.context { color: var(--text-muted); font-size: 8px; white-space: nowrap; }
.deferred { display: inline-flex; gap: 3px; align-items: center; color: var(--purple); font-size: 8px; }
button { border: none; background: none; color: var(--green); cursor: pointer; padding: 2px; }
.error { color: var(--red); font-size: 11px; }
@media (max-width: 760px) { .handoff-grid { grid-template-columns: 1fr; } }
</style>
