<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import { ATTACK_RANGES } from '~/types/daggerheart'
import type { EncounterAction } from '~/types/encounterActions'
import { readEncounterActions } from '~/utils/encounterActions'

const props = withDefaults(defineProps<{
  modelValue?: unknown
  disabled?: boolean
}>(), { disabled: false })
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>()
const types = ['attack', 'action', 'reaction', 'passive'] as const
const id = useId()
const entries = ref<Record<string, unknown>[]>([])
const errors = ref<string[]>([])
const malformed = ref(false)

watch(() => props.modelValue, value => {
  malformed.value = value !== undefined && (!Array.isArray(value) || value.some(entry =>
    !entry || typeof entry !== 'object' || Array.isArray(entry)))
  entries.value = Array.isArray(value)
    ? value.map(entry => entry && typeof entry === 'object' && !Array.isArray(entry) ? { ...entry, fearCost: entry.fearCost === undefined ? 1 : entry.fearCost } : {})
    : []
  errors.value = []
  if (value !== undefined) validate()
}, { immediate: true })

function publish() {
  emit('update:modelValue', entries.value.map(entry => ({ ...entry })))
}

function add() {
  if (props.disabled || malformed.value) return
  entries.value.push({
    id: crypto.randomUUID(), name: '', type: 'action', fearCost: 1,
    description: '', trigger: '',
  })
  publish()
}

function remove(index: number) {
  if (props.disabled || malformed.value) return
  entries.value.splice(index, 1)
  publish()
}

function changeType(entry: Record<string, unknown>) {
  if (entry.type === 'attack') {
    entry.modifier ??= 0
    entry.damage ??= ''
    entry.damageType ??= 'physical'
    entry.range ??= 'melee'
  }
  publish()
}

function validDamage(value: unknown) {
  if (typeof value !== 'string' || value.length > 256) return false
  const expression = value.replace(/\s/g, '')
  if (!/^(?:(?:[1-9]\d*)?d[1-9]\d*|\d+)(?:[+-](?:(?:[1-9]\d*)?d[1-9]\d*|\d+))*$/i.test(expression)) return false
  let count = 0
  for (const match of expression.matchAll(/(\d*)d(\d+)/gi)) {
    count += Number(match[1] || 1)
    if (Number(match[2]) > 1000) return false
  }
  return count <= 100
}

function validate(): EncounterAction[] | null {
  const next: string[] = []
  if (malformed.value) next.push('Stored actions are malformed. Repair the actions list in the vault before saving; existing data has not been replaced.')
  const ids = new Set<string>()
  const result = entries.value.map((entry, index) => {
    const prefix = `Entry ${index + 1}`
    const integer = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value)
    if (typeof entry.id !== 'string' || !entry.id.trim() || ids.has(entry.id)) next.push(`${prefix}: ID must be present and unique. Repair this entry in the vault.`)
    else ids.add(entry.id)
    if (typeof entry.name !== 'string' || !entry.name.trim()) next.push(`${prefix}: Enter a name.`)
    if (!types.some(type => type === entry.type)) next.push(`${prefix}: Choose attack, action, reaction, or passive.`)
    if (!integer(entry.fearCost) || Number(entry.fearCost) < 0 || Number(entry.fearCost) > 12) next.push(`${prefix}: Fear cost must be an integer from 0 to 12.`)
    if (typeof entry.description !== 'string') next.push(`${prefix}: Description must be text.`)
    if (typeof entry.trigger !== 'string') next.push(`${prefix}: Trigger must be text.`)
    if (entry.type === 'attack') {
      if (!integer(entry.modifier)) next.push(`${prefix}: Attack modifier must be a signed integer.`)
      if (!validDamage(entry.damage)) next.push(`${prefix}: Enter valid damage dice, such as 2d6+3 (at most 100 dice, up to d1000).`)
      if (!['physical', 'magic'].includes(String(entry.damageType))) next.push(`${prefix}: Choose physical or magic damage.`)
      if (entry.range !== undefined && typeof entry.range !== 'string') next.push(`${prefix}: Attack range must be text.`)
    }
    return {
      ...entry, fearCost: Number(entry.fearCost),
      ...(entry.type === 'attack' ? { modifier: Number(entry.modifier) } : {}),
    } as unknown as EncounterAction
  })
  if (!next.length) {
    try {
      readEncounterActions({ actions: result })
    } catch (error) {
      next.push(error instanceof Error ? error.message : 'Check the structured action fields.')
    }
  }
  errors.value = next
  return next.length ? null : result
}
defineExpose({ validate })
</script>

<template>
  <div class="action-editor">
    <p class="hint">Add explicit features for use during play. New entries cost 1 Fear. Passives are reference-only: they never spend Fear, regardless of the saved cost.</p>
    <div v-if="errors.length" :id="`${id}-errors`" class="action-errors" role="alert">
      <strong>Check the structured actions.</strong>
      <ul><li v-for="error in errors" :key="error">{{ error }}</li></ul>
    </div>
    <p v-if="!entries.length && !malformed" class="empty">No structured actions. Existing description text stays unchanged.</p>
    <fieldset v-for="(entry, index) in entries" :key="String(entry.id || index)" class="entry" :disabled="disabled || malformed" :aria-describedby="errors.length ? `${id}-errors` : undefined">
      <legend>{{ typeof entry.name === 'string' && entry.name.trim() ? entry.name : `New entry ${index + 1}` }}</legend>
      <div class="entry-heading">
        <label>Name<input v-model="entry.name" :name="`action-${index}-name`" required @input="publish" /></label>
        <label class="cost">Fear cost<input v-model="entry.fearCost" :name="`action-${index}-fearCost`" type="number" min="0" max="12" step="1" required @input="publish" /></label>
      </div>
      <div class="entry-grid">
        <label>Type
          <select v-model="entry.type" :name="`action-${index}-type`" @change="changeType(entry)">
            <option v-for="type in types" :key="type" :value="type">{{ type }}</option>
          </select>
        </label>
        <label>Trigger<input v-model="entry.trigger" :name="`action-${index}-trigger`" placeholder="When does this apply?" @input="publish" /></label>
      </div>
      <p v-if="entry.type === 'passive'" class="hint">Passive — reference only. No Fear is spent.</p>
      <div v-if="entry.type === 'attack'" class="entry-grid attack-fields">
        <label>Attack modifier<input v-model="entry.modifier" :name="`action-${index}-modifier`" type="number" step="1" required @input="publish" /></label>
        <label>Damage<input v-model="entry.damage" :name="`action-${index}-damage`" placeholder="2d6+3" required @input="publish" /></label>
        <label>Damage type<select v-model="entry.damageType" :name="`action-${index}-damageType`" @change="publish"><option value="physical">Physical</option><option value="magic">Magic</option></select></label>
        <label>Range<input v-model="entry.range" :name="`action-${index}-range`" :list="`${id}-${index}-ranges`" placeholder="melee, close, far…" @input="publish" /><datalist :id="`${id}-${index}-ranges`"><option v-for="range in ATTACK_RANGES" :key="range" :value="range" /></datalist></label>
      </div>
      <label>Description<textarea v-model="entry.description" :name="`action-${index}-description`" rows="3" @input="publish" /></label>
      <button type="button" class="remove" :aria-label="`Remove ${entry.name || `entry ${index + 1}`}`" @click="remove(index)">Remove entry</button>
    </fieldset>
    <button type="button" class="add" :disabled="disabled || malformed" :aria-describedby="`${id}-add-hint`" @click="add">Add action or feature</button>
    <span :id="`${id}-add-hint`" class="hint">Attack, action, reaction, or passive</span>
  </div>
</template>

<style scoped>
.action-editor { display: grid; gap: 10px; font-family: var(--font-body); min-width: 0; }
.hint, .empty { color: var(--text-secondary); font-size: 11px; line-height: 1.5; }
.entry { min-width: 0; padding: 12px; border: 1px solid var(--border); border-left: 3px solid var(--encounter-accent, var(--red)); border-radius: var(--radius-md); background: var(--bg-secondary); display: grid; gap: 10px; }
legend { padding: 0 6px; color: var(--text-primary); font: 600 16px var(--font-display); overflow-wrap: anywhere; }
.entry-heading { display: grid; grid-template-columns: minmax(0, 1fr) 85px; gap: 10px; }
.entry-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.cost { color: var(--encounter-accent, var(--red)); font-weight: 600; }
.cost input { border-color: var(--encounter-accent, var(--red)); font-variant-numeric: tabular-nums; }
label { display: grid; gap: 5px; min-width: 0; color: var(--text-secondary); font-size: 12px; }
input, select, textarea { width: 100%; min-width: 0; padding: 8px; color: var(--text-primary); background: var(--bg-tertiary); font: 13px var(--font-body); }
select { text-transform: capitalize; }
textarea { resize: vertical; line-height: 1.5; }
button { justify-self: start; padding: 7px 10px; font-size: 12px; color: var(--text-secondary); background: var(--bg-tertiary); }
.add { color: var(--encounter-accent, var(--red)); border-color: var(--encounter-accent, var(--red)); }
.remove { justify-self: end; }
.action-errors { padding: 10px; border: 1px solid var(--red); background: var(--red-bg); border-radius: var(--radius-md); color: var(--text-primary); font-size: 12px; }
.action-errors ul { margin: 6px 0 0; padding-left: 18px; }
input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid var(--encounter-accent, var(--red)); outline-offset: 2px; }
:disabled { opacity: .6; }
@media (max-width: 420px) { .entry-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
