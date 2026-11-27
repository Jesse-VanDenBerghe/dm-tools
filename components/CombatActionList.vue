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
        <span class="action-type ui-label">{{ action.type }}</span>
        <span v-if="action.type !== 'passive' && action.fearCost > 0" class="fear-cost">{{ action.fearCost }} Fear</span>
      </header>
      <p v-if="action.trigger" class="action-trigger">When: {{ action.trigger }}</p>
      <WikilinkBody v-if="action.description" :text="action.description" />
      <p v-if="action.type === 'attack'" class="attack-stats">{{ (action.modifier ?? 0) >= 0 ? '+' : '' }}{{ action.modifier }} to hit · {{ action.damage }} {{ action.damageType }} · {{ action.range }}</p>
      <button v-if="action.type !== 'passive' || action.steps?.length" type="button" class="ui-btn-outline" :disabled="disabled || fear < action.fearCost" @click="emit('use', action)">
        {{ fear < action.fearCost ? `Needs ${action.fearCost} Fear · ${fear} available` : `Use ${action.type}` }}
      </button>
    </article>
  </div>
</template>

<style scoped>
/* open rows split by copper hairlines, not boxed cards */
.combat-action-list { display: flex; flex-direction: column; margin-top: 14px; }
.combat-action { position: relative; padding: 12px 0; }
.combat-action::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 1px; pointer-events: none; background: linear-gradient(90deg, var(--accent-line), transparent 80%); }
header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
header strong { flex: 1; font: 400 16px/1.3 var(--font-display); overflow-wrap: anywhere; }
.fear-cost { color: var(--accent); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.action-trigger, .attack-stats { font-size: 12px; color: var(--text-secondary); line-height: 1.5; margin: 6px 0 0; }
.combat-action :deep(.wikilink-body) { font-size: 13px; margin: 6px 0; }
button { margin-top: 10px; }
.action-error { margin: 0; font-size: 12px; color: var(--red); }
</style>
