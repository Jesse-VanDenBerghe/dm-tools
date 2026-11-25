<script setup lang="ts">
import { Clock3, Pin, Wrench } from '@lucide/vue'
import type { DaggerheartAssistState } from '~/types/daggerheart'

defineProps<{ state: DaggerheartAssistState }>()

const emit = defineEmits<{
  manage: []
  rest: []
}>()
</script>

<template>
  <div class="status-strip">
    <button class="status-group" @click="emit('manage')">
      <Clock3 :size="11" />
      <span v-if="state.countdowns.length">
        <strong>{{ state.countdowns[0].label }}</strong>
        {{ state.countdowns[0].current }} left
        <template v-if="state.countdowns.length > 1"> · +{{ state.countdowns.length - 1 }}</template>
      </span>
      <span v-else>No active clocks</span>
    </button>
    <button class="status-group" @click="emit('manage')">
      <Pin :size="11" />
      <span v-if="state.watchItems.length">
        <strong>{{ state.watchItems[0].label }}</strong>
        <template v-if="state.watchItems.length > 1"> · +{{ state.watchItems.length - 1 }}</template>
      </span>
      <span v-else>Nothing pinned</span>
    </button>
    <button class="rest-btn" @click="emit('rest')"><Wrench :size="11" /> Rest</button>
  </div>
</template>

<style scoped>
.status-strip {
  display: grid; grid-template-columns: 1fr 1fr auto; gap: 0;
  border-top: 1px solid var(--border); background: var(--bg-sidebar); flex-shrink: 0;
}
.status-group, .rest-btn {
  min-width: 0; display: flex; align-items: center; gap: 6px; padding: 8px 10px;
  border: none; border-right: 1px solid var(--border); border-radius: 0;
  background: none; color: var(--text-muted); font-size: 9px; text-align: left;
}
.status-group span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.status-group strong { color: var(--text-secondary); font-weight: 500; }
.status-group:hover, .rest-btn:hover { color: var(--accent); background: var(--accent-bg); }
.rest-btn { border-right: 0; color: var(--green); white-space: nowrap; }
@media (max-width: 1250px) {
  .status-strip { grid-template-columns: 1fr auto; }
  .status-group:nth-child(2) { display: none; }
}
</style>
