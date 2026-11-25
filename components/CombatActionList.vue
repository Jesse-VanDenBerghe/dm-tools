<script setup lang="ts">
import type { EncounterAction } from '~/types/encounterActions'
import { readEncounterActions } from '~/utils/encounterActions'

const props = withDefaults(defineProps<{
  data: Record<string, unknown>
  fear: number
  disabled?: boolean
}>(), { disabled: false })
const emit = defineEmits<{ use: [action: EncounterAction] }>()
const actionState = computed(() => {
  try {
    return { actions: readEncounterActions(props.data), error: '' }
  } catch (cause) {
    return { actions: [], error: cause instanceof Error ? cause.message : 'Could not read these actions. Check the library template.' }
  }
})
</script>

<template>
  <div v-if="actionState.actions.length || actionState.error" class="combat-action-list">
    <p v-if="actionState.error" class="action-error" role="alert">{{ actionState.error }}</p>
    <article v-for="action in actionState.actions" :key="action.id" class="combat-action">
      <header>
        <strong>{{ action.name }}</strong>
        <span class="action-type">{{ action.type }}</span>
        <span v-if="action.type !== 'passive' && action.fearCost > 0" class="fear-cost">{{ action.fearCost }} Fear</span>
      </header>
      <p v-if="action.trigger" class="action-trigger">When: {{ action.trigger }}</p>
      <WikilinkBody v-if="action.description" :text="action.description" />
      <p v-if="action.type === 'attack'" class="attack-stats">{{ (action.modifier ?? 0) >= 0 ? '+' : '' }}{{ action.modifier }} to hit · {{ action.damage }} {{ action.damageType }} · {{ action.range }}</p>
      <button v-if="action.type !== 'passive'" type="button" :disabled="disabled || fear < action.fearCost" @click="emit('use', action)">
        {{ fear < action.fearCost ? `Needs ${action.fearCost} Fear · ${fear} available` : `Use ${action.type}` }}
      </button>
    </article>
  </div>
</template>

<style scoped>
.combat-action-list { display: grid; gap: 10px; margin-top: 14px; }
.combat-action { padding: 12px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-tertiary); }
header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
header strong { flex: 1; font-size: 14px; overflow-wrap: anywhere; }
.action-type { color: var(--text-secondary); font-size: 10px; text-transform: capitalize; }
.fear-cost { color: var(--accent); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.action-trigger, .attack-stats { font-size: 12px; color: var(--text-secondary); line-height: 1.5; margin-top: 8px; }
.combat-action :deep(.wikilink-body) { font-size: 13px; margin: 8px 0; }
button { margin-top: 10px; font-size: 12px; color: var(--accent); background: var(--accent-bg); border-color: var(--accent-border); }
button:disabled { color: var(--text-secondary); opacity: .65; }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.action-error { font-size: 12px; color: var(--red); }
</style>
