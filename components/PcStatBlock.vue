<script setup lang="ts">
import { Minus, Plus } from '@lucide/vue'

const props = defineProps<{
  entityType: string
  slug: string
  data: Record<string, unknown>
  body: string
  compact?: boolean
}>()

const emit = defineEmits<{
  updated: [data: Record<string, unknown>]
}>()

const api = useApi()
function normalizePcData(data: Record<string, unknown>) {
  if (props.entityType === 'pc' && data.current_hope === undefined && data.hope !== undefined) {
    return { ...data, current_hope: Math.max(0, Math.min(6, Number(data.hope) || 0)) }
  }
  return { ...data }
}

const localData = ref(normalizePcData(props.data))
const combatSyncTrigger = useState('combatSyncTrigger', () => 0)
const saveError = ref('')

watch(() => props.data, (d) => { localData.value = normalizePcData(d) })

function stat(key: string): number {
  return Number(localData.value[key]) || 0
}

function formatModifier(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`
}

const combatSyncFields = new Set([
  'max_hp', 'max_stress', 'armor_slots', 'evasion', 'threshold_major', 'threshold_severe',
  'current_hope',
])
const nonNegativeFields = new Set([
  'evasion', 'armor_score', 'armor_slots', 'max_hp', 'max_stress',
  'threshold_major', 'threshold_severe', 'max_hope', 'current_hope', 'proficiency',
])

async function adjust(key: string, delta: number) {
  const previous = localData.value
  const raw = stat(key) + delta
  const value = key === 'current_hope'
    ? Math.max(0, Math.min(6, raw))
    : nonNegativeFields.has(key)
      ? Math.max(0, raw)
      : raw
  const updated = { ...localData.value, [key]: value }
  localData.value = updated
  emit('updated', updated)
  saveError.value = ''
  try {
    await api.put(`/api/vault/${props.entityType}/${props.slug}`, {
      data: updated,
      content: props.body,
    })
    if (props.entityType === 'pc' && combatSyncFields.has(key)) {
      await api.post('/api/combat/sync-pc', { pcSlug: props.slug, data: updated })
      combatSyncTrigger.value++
    }
  }
  catch (err) {
    localData.value = previous
    emit('updated', previous)
    saveError.value = err instanceof Error ? err.message : 'Could not update character'
  }
}

const traits = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'] as const

// grouped like the character sheet; each group is its own shaded segment with a caption
const statGroups = [
  { label: 'Defense', stats: [{ key: 'evasion', label: 'Evasion' }, { key: 'armor_score', label: 'Armor' }, { key: 'armor_slots', label: 'Slots' }] },
  { label: 'Health', stats: [{ key: 'max_hp', label: 'HP' }, { key: 'max_stress', label: 'Stress' }] },
  { label: 'Thresholds', stats: [{ key: 'threshold_major', label: 'Major', cls: 'major' }, { key: 'threshold_severe', label: 'Severe', cls: 'severe' }] },
  { label: 'Resources', stats: [{ key: 'current_hope', label: 'Hope' }, { key: 'proficiency', label: 'Prof.' }, { key: 'level', label: 'Level' }] },
] as const
</script>

<template>
  <div class="pc-stats ui-statblock" :class="{ compact }">
    <p v-if="saveError" class="save-error">{{ saveError }}</p>
    <h4 class="group-label traits-label">Traits</h4>
    <dl class="ui-stat-bar traits-row" :class="{ compact }">
      <div v-for="t in traits" :key="t" class="ui-stat-cell pc-stat-box trait-box">
        <dt class="ui-stat-label">{{ t }}</dt>
        <dd class="stat-adjust">
          <button class="adj-btn" :aria-label="`Lower ${t}`" @click="adjust(t, -1)"><Minus :size="10" /></button>
          <span class="ui-stat-value">{{ formatModifier(stat(t)) }}</span>
          <button class="adj-btn" :aria-label="`Raise ${t}`" @click="adjust(t, 1)"><Plus :size="10" /></button>
        </dd>
      </div>
    </dl>
    <div class="vitals-row">
      <section v-for="g in statGroups" :key="g.label" class="stat-group">
        <h4 class="group-label">{{ g.label }}</h4>
        <dl class="ui-stat-bar" :class="{ compact }">
          <div v-for="s in g.stats" :key="s.key" class="ui-stat-cell pc-stat-box" :class="'cls' in s ? s.cls : ''">
            <dt class="ui-stat-label">{{ s.label }}</dt>
            <dd class="stat-adjust">
              <button class="adj-btn" :aria-label="`Lower ${s.label}`" @click="adjust(s.key, -1)"><Minus :size="10" /></button>
              <span class="ui-stat-value">{{ stat(s.key) }}</span>
              <button class="adj-btn" :aria-label="`Raise ${s.label}`" @click="adjust(s.key, 1)"><Plus :size="10" /></button>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* printed stat block (.ui-statblock bars): traits band, then one grouped stat bar; +/- show on hover */
.pc-stats { display: flex; flex-direction: column; gap: 10px; margin-bottom: 28px; }
.pc-stats.compact { gap: 8px; margin-bottom: 18px; }
.save-error { margin: 0; color: var(--red); font-size: 11px; }
dl, dd { margin: 0; }

.ui-stat-cell { flex: 1 0 auto; }
/* separate segments so each field group reads on its own; stronger cell dividers than the shared bar */
.traits-row .ui-stat-cell + .ui-stat-cell, .stat-group .ui-stat-cell + .ui-stat-cell { border-left-color: var(--accent-line-strong); }
.vitals-row { display: flex; flex-wrap: wrap; gap: 10px 14px; margin-top: 6px; }
.stat-group { flex: 1 1 auto; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.stat-group .ui-stat-bar { flex: 1; background: var(--accent-bg); border-top: 1px solid var(--accent-line-strong); }
.group-label { margin: 0; font: 400 13px/1.2 var(--font-display); font-style: italic; color: var(--text-secondary); }
.compact .vitals-row { gap: 8px 10px; }
.compact .group-label { font-size: 12px; }
.traits-label { margin-bottom: -6px; }
.traits-row { background: var(--accent-bg); border-top: 1px solid var(--accent-line-strong); }
.traits-row .ui-stat-value { font-size: 28px; }
.traits-row.compact .ui-stat-value { font-size: 20px; }
.major .ui-stat-value, .major .ui-stat-label { color: var(--purple); }
.severe .ui-stat-value, .severe .ui-stat-label { color: var(--red); }

.stat-adjust { display: flex; align-items: center; gap: 2px; }
.adj-btn {
  background: none; border: none; color: var(--text-secondary);
  width: 16px; height: 16px; padding: 0; /* the global button padding would squeeze the icon to nothing */
  border-radius: 50%; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  opacity: 0; transition: opacity var(--transition-fast), color var(--transition-fast), background var(--transition-fast);
}
.compact .adj-btn { width: 14px; height: 14px; }
.pc-stat-box:hover .adj-btn, .adj-btn:focus-visible { opacity: 1; }
.adj-btn:hover { color: var(--accent); background: var(--accent-bg); }
</style>
