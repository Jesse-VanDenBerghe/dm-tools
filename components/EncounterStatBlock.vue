<script setup lang="ts">
import { computed } from 'vue'
import { describeFeature, readEncounterActions } from '~/utils/encounterActions'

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
    { key: 'thresholdMajor', label: 'Major', cls: 'major group-start' },
    { key: 'thresholdSevere', label: 'Severe', cls: 'severe' },
    { key: 'maxHp', label: 'HP', cls: 'group-start' }, { key: 'maxStress', label: 'Stress' },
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
  <article class="encounter-stat-block ui-statblock" :class="[entityType, { compact }]">
    <header>
      <h3>{{ display('name') }}</h3>
      <p class="identity">
        <span class="kind">{{ entityType }}</span>
        <span>Tier {{ display('tier') }}</span>
        <span class="role">{{ display(entityType === 'adversary' ? 'role' : 'environmentType') }}</span>
      </p>
    </header>
    <dl class="stats ui-stat-bar" :class="{ compact }">
      <div v-for="stat in stats" :key="stat.key" class="ui-stat-cell" :class="stat.cls" :data-stat="stat.key">
        <dt class="ui-stat-label">{{ stat.label }}</dt><dd class="ui-stat-value">{{ display(stat.key) }}</dd>
      </div>
    </dl>
    <template v-if="entityType === 'adversary'">
      <section class="attack">
        <h4 class="action-title">Basic attack <span v-if="attackFearCost !== 0" class="fear-cost">{{ attackFearCost === null ? 'Invalid Fear cost' : `${attackFearCost} Fear` }}</span></h4>
        <p v-if="attackFearCost === null" role="alert">Basic attack Fear cost must be an integer from 0 to 12. Repair the saved template.</p>
        <p class="attack-line">
          <span class="atk">ATK {{ attackModifier }}</span>
          <span class="sep" aria-hidden="true">|</span><span class="attack-name">{{ display('attackName') }}</span>
          <span>{{ display('attackRange') }}</span>
          <span class="sep" aria-hidden="true">|</span><span>{{ display('attackDamage') }} <span class="dmg-type">{{ display('attackDamageType') }}</span></span>
        </p>
      </section>
      <p class="cue"><span class="cue-label">Motives &amp; tactics</span> {{ display('motivesTactics') }}</p>
      <p class="cue"><span class="cue-label">Experiences</span> {{ display('experiences') }}</p>
    </template>
    <template v-else>
      <p class="cue"><span class="cue-label">Impulses</span> {{ display('impulses') }}</p>
      <p class="cue"><span class="cue-label">Potential adversaries</span> {{ display('potentialAdversaries') }}</p>
    </template>
    <section v-if="showActions && actionState.error" class="action-error" role="alert">
      <h4>Structured actions unavailable</h4>
      <p>{{ actionState.error }}. Repair the saved template in the library or vault.</p>
    </section>
    <section v-if="showActions && actionState.actions.length" class="structured-actions">
      <h4 class="features-title">Features</h4>
      <article v-for="action in actionState.actions" :key="action.id" class="structured-action" :data-action-id="action.id">
        <div class="action-title">
          <h5>{{ action.name }}</h5>
          <span class="action-type">{{ action.type }}<span v-if="action.type === 'passive' && !action.steps?.length"> · Reference only</span></span>
          <span v-if="action.fearCost > 0" class="fear-cost">{{ action.fearCost }} Fear<span v-if="action.type === 'passive'"> · no spending</span></span>
        </div>
        <p v-if="action.trigger" class="trigger"><span class="cue-label">Trigger</span> {{ action.trigger }}</p>
        <p v-if="action.type === 'attack'" class="attack-line structured-attack">
          <span class="atk">ATK {{ Number(action.modifier) >= 0 ? '+' : '' }}{{ action.modifier }}</span>
          <span class="sep" aria-hidden="true">|</span><span>{{ action.range || '—' }}</span>
          <span class="sep" aria-hidden="true">|</span><span>{{ action.damage }} <span class="dmg-type">{{ action.damageType }}</span></span>
        </p>
        <p v-if="action.description" class="description">{{ action.description }}</p>
        <FeatureLines v-if="describeFeature(action).length" class="rule-lines" aria-label="Rules" :lines="describeFeature(action, { source: display('name') })" />
      </article>
    </section>
  </article>
</template>

<style scoped>
/* printed stat block: tapered copper bars top/bottom (.ui-statblock), shaded stat bar, inline cues; side colour on kind and Fear */
.encounter-stat-block { --encounter-accent: var(--red); min-width: 0; color: var(--text-primary); font: 13px/1.55 var(--font-body); overflow-wrap: anywhere; }
.environment { --encounter-accent: var(--blue); }
header { margin-bottom: 12px; }
h3 { margin: 0; font: 400 26px/1.15 var(--font-display); letter-spacing: .3px; }
.identity { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; margin: 4px 0 0; font: italic 14px/1.3 var(--font-display); color: var(--text-secondary); }
.identity > span + span::before { content: '·'; margin-right: 8px; color: var(--text-muted); font-style: normal; }
.kind { color: var(--encounter-accent); font: 10px/1 var(--font-body); text-transform: uppercase; letter-spacing: 1.2px; font-style: normal; }
.role, .dmg-type, .action-type { text-transform: capitalize; }
dl, dd { margin: 0; }
.major .ui-stat-value, .major .ui-stat-label { color: var(--purple); }
.severe .ui-stat-value, .severe .ui-stat-label { color: var(--red); }

.attack { margin-top: 16px; }
h4 { margin: 0 0 4px; color: var(--accent); font: 400 16px/1.2 var(--font-display); }
.action-title { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
.attack-line { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; margin: 0; }
.atk { font-weight: 700; letter-spacing: .4px; }
.attack-name { font-style: italic; }
.attack-name::after { content: ':'; font-style: normal; }
.sep { color: var(--accent-line-strong); }
.cue { margin: 8px 0 0; white-space: pre-wrap; }
.cue-label { margin-right: 4px; color: var(--accent); font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; white-space: nowrap; }
.cue-label::after { content: ':'; }
[role="alert"] { margin: 4px 0 0; color: var(--red); }

/* features: centred title between two rules, each feature reads "Name  Type  Fear" then its text */
.structured-actions { margin-top: 16px; }
.features-title { display: flex; align-items: center; gap: 12px; margin-bottom: 4px; font-size: 13px; text-transform: uppercase; letter-spacing: 2.4px; }
.features-title::before, .features-title::after { content: ''; flex: 1; height: 1px; background: var(--accent-line-strong); }
.structured-action { padding: 10px 0; }
.structured-action + .structured-action { border-top: 1px solid var(--accent-line); }
h5 { margin: 0; color: var(--text-primary); font: 600 italic 16px/1.3 var(--font-display); }
.action-type { color: var(--text-secondary); font-size: 11px; font-style: italic; }
.fear-cost { flex-shrink: 0; padding: 1px 7px; border: 1px solid var(--encounter-accent); border-radius: 999px; color: var(--encounter-accent); font: 400 10px/1.5 var(--font-body); font-style: normal; font-variant-numeric: tabular-nums; }
.trigger, .description, .structured-attack { margin: 4px 0 0; white-space: pre-wrap; }
.structured-attack { font-size: 12px; }
.rule-lines { margin: 6px 0 0; font-size: 12px; }
.action-error { margin-top: 14px; }
.action-error h4, .action-error p { color: var(--red); margin: 0; }

.compact { font-size: 12px; }
.compact h3 { font-size: 21px; }
.compact.ui-statblock { padding: 12px 0; }
.compact .structured-action { padding: 8px 0; }
</style>
