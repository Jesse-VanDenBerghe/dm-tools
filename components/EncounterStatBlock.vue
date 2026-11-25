<script setup lang="ts">
import { computed } from 'vue'
import { readEncounterActions } from '~/utils/encounterActions'

const props = withDefaults(defineProps<{
  entityType: 'adversary' | 'environment'
  data: Record<string, unknown>
  compact?: boolean
  showActions?: boolean
}>(), { compact: false, showActions: true })

function display(key: string) {
  const value = props.data[key]
  return value === undefined || value === null || value === '' ? '—' : String(value)
}
const attackModifier = computed(() => {
  const value = props.data.attackModifier
  if (value === undefined || value === null || value === '') return '—'
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? `+${number}` : String(value)
})
const attackFearCost = computed(() => {
  const value = props.data.attackFearCost === undefined ? 1 : props.data.attackFearCost
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 12 ? value : null
})
const stats = computed(() => [
  { key: 'difficulty', label: 'Difficulty' },
  ...(props.entityType === 'adversary' ? [
    { key: 'maxHp', label: 'HP' }, { key: 'maxStress', label: 'Stress' },
    { key: 'thresholdMajor', label: 'Major threshold' },
    { key: 'thresholdSevere', label: 'Severe threshold' },
  ] : []),
])
const actionState = computed(() => {
  try {
    return { actions: readEncounterActions(props.data), error: '' }
  } catch (error) {
    return { actions: [], error: error instanceof Error ? error.message : 'Invalid structured actions.' }
  }
})
</script>

<template>
  <article class="encounter-stat-block" :class="[entityType, { compact }]">
    <header>
      <p class="kind">{{ entityType }}</p>
      <h3>{{ display('name') }}</h3>
      <dl class="identity">
        <div><dt>Tier</dt><dd>{{ display('tier') }}</dd></div>
        <div><dt>{{ entityType === 'adversary' ? 'Role' : 'Type' }}</dt><dd>{{ display(entityType === 'adversary' ? 'role' : 'environmentType') }}</dd></div>
      </dl>
    </header>
    <dl class="stats">
      <div v-for="stat in stats" :key="stat.key" :data-stat="stat.key">
        <dt>{{ stat.label }}</dt><dd>{{ display(stat.key) }}</dd>
      </div>
    </dl>
    <template v-if="entityType === 'adversary'">
      <section class="attack">
        <h4 class="action-title">Basic attack <span v-if="attackFearCost !== 0" class="fear-cost">{{ attackFearCost === null ? 'Invalid Fear cost' : `${attackFearCost} Fear` }}</span></h4>
        <p v-if="attackFearCost === null" role="alert">Basic attack Fear cost must be an integer from 0 to 12. Repair the saved template.</p>
        <dl class="attack-grid">
          <div class="attack-name"><dt>Name</dt><dd>{{ display('attackName') }}</dd></div>
          <div><dt>Modifier</dt><dd>{{ attackModifier }}</dd></div>
          <div><dt>Range</dt><dd>{{ display('attackRange') }}</dd></div>
          <div><dt>Damage</dt><dd>{{ display('attackDamage') }}</dd></div>
          <div><dt>Damage type</dt><dd>{{ display('attackDamageType') }}</dd></div>
        </dl>
      </section>
      <section><h4>Motives &amp; tactics</h4><p>{{ display('motivesTactics') }}</p></section>
      <section><h4>Experiences</h4><p>{{ display('experiences') }}</p></section>
    </template>
    <template v-else>
      <section><h4>Impulses</h4><p>{{ display('impulses') }}</p></section>
      <section><h4>Potential adversaries</h4><p>{{ display('potentialAdversaries') }}</p></section>
    </template>
    <section v-if="showActions && actionState.error" class="action-error" role="alert">
      <h4>Structured actions unavailable</h4>
      <p>{{ actionState.error }}. Repair the saved template in the library or vault.</p>
    </section>
    <section v-if="showActions && actionState.actions.length" class="structured-actions">
      <h4>Actions &amp; features</h4>
      <article v-for="action in actionState.actions" :key="action.id" class="structured-action" :data-action-id="action.id">
        <div class="action-title">
          <h5>{{ action.name }}</h5>
          <span v-if="action.fearCost > 0" class="fear-cost">{{ action.fearCost }} Fear<span v-if="action.type === 'passive'"> · no spending</span></span>
        </div>
        <p class="action-type">{{ action.type }}<span v-if="action.type === 'passive'"> · Reference only</span></p>
        <p v-if="action.trigger" class="trigger"><strong>Trigger:</strong> {{ action.trigger }}</p>
        <dl v-if="action.type === 'attack'" class="attack-grid structured-attack">
          <div><dt>Modifier</dt><dd>{{ Number(action.modifier) >= 0 ? '+' : '' }}{{ action.modifier }}</dd></div>
          <div><dt>Range</dt><dd>{{ action.range || '—' }}</dd></div>
          <div><dt>Damage</dt><dd>{{ action.damage }}</dd></div>
          <div><dt>Damage type</dt><dd>{{ action.damageType }}</dd></div>
        </dl>
        <p v-if="action.description" class="description">{{ action.description }}</p>
      </article>
    </section>
  </article>
</template>

<style scoped>
.encounter-stat-block { --encounter-accent: var(--red); min-width: 0; padding: 16px; border: 1px solid var(--border); border-top: 3px solid var(--encounter-accent); border-radius: var(--radius-md); background: var(--bg-secondary); color: var(--text-primary); font: 13px/1.5 var(--font-body); overflow-wrap: anywhere; }
.environment { --encounter-accent: var(--blue); }
header { padding-bottom: 12px; }
.kind { color: var(--encounter-accent); text-transform: uppercase; font-size: 10px; font-weight: 700; letter-spacing: .1em; }
h3 { margin: 3px 0 8px; font: 600 23px/1.15 var(--font-display); }
h4 { margin-bottom: 6px; color: var(--accent); font: 600 16px/1.2 var(--font-display); }
dl { margin: 0; }
dt { color: var(--text-secondary); font-size: 11px; }
dd { margin: 0; }
.identity { display: flex; flex-wrap: wrap; gap: 8px 18px; }
.identity > div { display: flex; align-items: baseline; gap: 6px; }
.identity dd, .attack-grid dd { text-transform: capitalize; }
.stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; border: 1px solid var(--border); background: var(--border); }
.stats > div { padding: 8px 10px; background: var(--bg-tertiary); }
.stats dd { font: 600 22px/1.3 var(--font-display); font-variant-numeric: tabular-nums; }
section { margin-top: 14px; border-top: 1px solid var(--border); padding-top: 12px; }
section p, .attack-name dd { white-space: pre-wrap; }
.attack-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
.attack-name { grid-column: 1 / -1; }
.attack-name dd { text-transform: none; font-weight: 600; }
.compact { padding: 12px; font-size: 12px; }
.compact h3 { font-size: 20px; }
.compact .stats > div { padding: 6px 8px; }
.compact section { margin-top: 10px; padding-top: 10px; }
.structured-action { margin-top: 12px; padding: 10px 0 0 10px; border-top: 1px solid var(--border); border-left: 2px solid var(--encounter-accent); }
.action-title { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 10px; }
h5 { margin: 0; color: var(--text-primary); font: 600 16px/1.3 var(--font-display); }
.fear-cost { flex-shrink: 0; padding: 2px 7px; border: 1px solid var(--encounter-accent); border-radius: var(--radius-sm); color: var(--encounter-accent); font: 600 11px/1.5 var(--font-body); font-variant-numeric: tabular-nums; }
.action-type { color: var(--text-secondary); text-transform: capitalize; font-size: 11px; margin: 4px 0 6px; }
.description, .trigger { margin-top: 6px; white-space: pre-wrap; }
.structured-attack { margin-top: 8px; }
.action-error { border-color: var(--red); }
</style>
