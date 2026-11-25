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

const defenseStats = [
  { key: 'evasion', label: 'Evasion' },
  { key: 'armor_score', label: 'Armor' },
  { key: 'armor_slots', label: 'Armor Slots' },
] as const

const vitalStats = [
  { key: 'max_hp', label: 'HP' },
  { key: 'max_stress', label: 'Stress' },
] as const

const thresholdStats = [
  { key: 'threshold_major', label: 'Major', cls: 'major' },
  { key: 'threshold_severe', label: 'Severe', cls: 'severe' },
] as const

const resourceStats = [
  { key: 'current_hope', label: 'Hope' },
  { key: 'proficiency', label: 'Prof.' },
  { key: 'level', label: 'Level' },
] as const
</script>

<template>
  <div class="pc-stats" :class="{ compact }">
    <p v-if="saveError" class="save-error">{{ saveError }}</p>
    <div class="pc-stats-row">
      <div v-for="s in defenseStats" :key="s.key" class="pc-stat-box">
        <button class="adj-btn" @click="adjust(s.key, -1)"><Minus :size="10" /></button>
        <div class="stat-center">
          <span class="pc-stat-value">{{ stat(s.key) }}</span>
          <span class="pc-stat-label">{{ s.label }}</span>
        </div>
        <button class="adj-btn" @click="adjust(s.key, 1)"><Plus :size="10" /></button>
      </div>
    </div>

    <div class="pc-stats-row traits-row">
      <div v-for="t in traits" :key="t" class="pc-stat-box trait-box">
        <button class="adj-btn" @click="adjust(t, -1)"><Minus :size="10" /></button>
        <div class="stat-center">
          <span class="pc-stat-value">{{ formatModifier(stat(t)) }}</span>
          <span class="pc-stat-label">{{ t }}</span>
        </div>
        <button class="adj-btn" @click="adjust(t, 1)"><Plus :size="10" /></button>
      </div>
    </div>

    <div class="pc-stats-row vitals-row">
      <div class="pc-stat-group">
        <div class="pc-stat-group-label">HP & Stress</div>
        <div class="pc-stat-group-row">
          <div v-for="s in vitalStats" :key="s.key" class="pc-stat-box">
            <button class="adj-btn" @click="adjust(s.key, -1)"><Minus :size="10" /></button>
            <div class="stat-center">
              <span class="pc-stat-value">{{ stat(s.key) }}</span>
              <span class="pc-stat-label">{{ s.label }}</span>
            </div>
            <button class="adj-btn" @click="adjust(s.key, 1)"><Plus :size="10" /></button>
          </div>
        </div>
      </div>
      <div class="pc-stat-group">
        <div class="pc-stat-group-label">Thresholds</div>
        <div class="pc-stat-group-row">
          <div v-for="s in thresholdStats" :key="s.key" class="pc-stat-box" :class="s.cls">
            <button class="adj-btn" @click="adjust(s.key, -1)"><Minus :size="10" /></button>
            <div class="stat-center">
              <span class="pc-stat-value">{{ stat(s.key) }}</span>
              <span class="pc-stat-label">{{ s.label }}</span>
            </div>
            <button class="adj-btn" @click="adjust(s.key, 1)"><Plus :size="10" /></button>
          </div>
        </div>
      </div>
      <div class="pc-stat-group">
        <div class="pc-stat-group-label">Resources</div>
        <div class="pc-stat-group-row">
          <div v-for="s in resourceStats" :key="s.key" class="pc-stat-box">
            <button class="adj-btn" @click="adjust(s.key, -1)"><Minus :size="10" /></button>
            <div class="stat-center">
              <span class="pc-stat-value">{{ stat(s.key) }}</span>
              <span class="pc-stat-label">{{ s.label }}</span>
            </div>
            <button class="adj-btn" @click="adjust(s.key, 1)"><Plus :size="10" /></button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pc-stats {
  display: flex; flex-direction: column; gap: 20px;
  margin-bottom: 28px;
}
.pc-stats.compact { gap: 14px; margin-bottom: 18px; }
.save-error { margin: 0; color: var(--red); font-size: 10px; text-align: center; }

.pc-stats-row {
  display: flex; justify-content: center; gap: 20px; flex-wrap: wrap;
}
.compact .pc-stats-row { gap: 12px; }

.pc-stat-box {
  display: flex; align-items: center; gap: 4px;
}
.stat-center {
  display: flex; flex-direction: column; align-items: center; gap: 1px;
  min-width: 36px;
}
.compact .stat-center { min-width: 28px; }

.pc-stat-value {
  font-family: var(--font-display);
  font-size: 22px; color: var(--text-primary);
  line-height: 1;
}
.compact .pc-stat-value { font-size: 18px; }

.pc-stat-label {
  font-size: 9px; text-transform: uppercase; letter-spacing: 1px;
  color: var(--accent);
}
.compact .pc-stat-label { font-size: 8px; letter-spacing: 0.6px; }

.traits-row {
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid rgba(208, 152, 92, 0.15);
  border-bottom: 1px solid rgba(208, 152, 92, 0.15);
}
.compact .traits-row { padding: 8px 0; gap: 6px; }

.trait-box .pc-stat-value { font-size: 20px; }
.compact .trait-box .pc-stat-value { font-size: 16px; }
.trait-box .pc-stat-label { color: var(--text-muted); }

.vitals-row { gap: 28px; }
.compact .vitals-row { gap: 16px; }

.pc-stat-group {
  display: flex; flex-direction: column; align-items: center; gap: 8px;
}
.compact .pc-stat-group { gap: 4px; }

.pc-stat-group-label {
  font-family: var(--font-display);
  font-size: 9px; text-transform: uppercase; letter-spacing: 1.5px;
  color: var(--accent);
}
.compact .pc-stat-group-label { font-size: 8px; letter-spacing: 1px; }

.pc-stat-group-row { display: flex; gap: 12px; }
.compact .pc-stat-group-row { gap: 8px; }

.major .pc-stat-value { color: var(--purple); }
.major .pc-stat-label { color: var(--purple); }
.severe .pc-stat-value { color: var(--red); }
.severe .pc-stat-label { color: var(--red); }

.adj-btn {
  background: none; border: 1px solid var(--border);
  color: var(--text-muted);
  width: 18px; height: 18px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  padding: 0;
  opacity: 0;
  transition: all var(--transition-fast);
}
.compact .adj-btn { width: 16px; height: 16px; }

.pc-stat-box:hover .adj-btn { opacity: 1; }
.adj-btn:hover { border-color: var(--accent); color: var(--accent); }
</style>
