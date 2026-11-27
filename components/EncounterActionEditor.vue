<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import { X } from '@lucide/vue'
import { ATTACK_RANGES } from '~/types/daggerheart'
import type { EncounterAction } from '~/types/encounterActions'
import { describeFeature, readEncounterActions } from '~/utils/encounterActions'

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

// the rule lines under the description; each one is added with a chip and removed with its ✕
const TRAITS = ['Agility', 'Strength', 'Finesse', 'Instinct', 'Presence', 'Knowledge']
const EVENTS = [
  { on: 'attack.declared', label: 'is about to attack' }, { on: 'attack.hit', label: 'hits with an attack' }, { on: 'attack.missed', label: 'misses an attack' },
  { on: 'damage.dealt', label: 'takes damage' }, { on: 'hp.marked', label: 'marks HP' },
  { on: 'stress.marked', label: 'marks Stress' }, { on: 'condition.gained', label: 'gains a condition' }, { on: 'defeated', label: 'is defeated' },
]
const LINE_DEFAULTS: Record<string, () => unknown> = {
  when: () => [{ on: 'attack.hit', who: 'self' }],
  if: () => 'target:condition:vulnerable',
  cost: () => ({ stress: 1 }),
  targets: () => ({ pick: 'one', side: 'pc' }),
  check: () => ({ trait: 'Agility' }),
  uses: () => ({ max: 1, per: 'combat' }),
}
const LINE_LABELS: Record<string, string> = { when: 'When', uses: 'Uses', if: 'Only if', cost: 'Cost', targets: 'Targets', check: 'Reaction roll' }
function addLine(entry: Record<string, unknown>, key: string) {
  entry[key] = LINE_DEFAULTS[key]!()
  publish()
}
function removeLine(entry: Record<string, unknown>, key: string) {
  delete entry[key]
  publish()
}
function patch(entry: Record<string, unknown>, key: string, value: Record<string, unknown>) {
  const next = { ...(entry[key] as Record<string, unknown>), ...value }
  for (const k of Object.keys(next)) if (next[k] === undefined || next[k] === '') delete next[k]
  entry[key] = next
  publish()
}
function triggers(entry: Record<string, unknown>) {
  return (Array.isArray(entry.when) ? entry.when : []) as Array<Record<string, unknown>>
}
function setTrigger(entry: Record<string, unknown>, index: number, value: Record<string, unknown> | null) {
  const next = triggers(entry).map((t, i) => (i === index ? (value ? { ...t, ...value } : null) : t)).filter(Boolean) as Array<Record<string, unknown>>
  for (const t of next) if (t.if === undefined) delete t.if
  if (next.length) entry.when = next
  else delete entry.when
  publish()
}
function setSteps(entry: Record<string, unknown>, steps: unknown[]) {
  if (steps.length) entry.steps = steps
  else delete entry.steps
  publish()
}
function preview(entry: Record<string, unknown>): string[] {
  try {
    const [action] = readEncounterActions({ actions: [{ ...entry, fearCost: Number(entry.fearCost), ...(entry.type === 'attack' ? { modifier: Number(entry.modifier) } : {}) }] })
    return action ? describeFeature(action) : []
  } catch { return [] }
}
const num = (event: Event) => {
  const n = Number((event.target as HTMLInputElement).value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}
const text = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value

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
    <p class="ui-help hint">Add explicit features for use during play. New entries cost 1 Fear. Passives are reference-only: they never spend Fear, regardless of the saved cost.</p>
    <div v-if="errors.length" :id="`${id}-errors`" class="action-errors" role="alert">
      <strong>Check the structured actions.</strong>
      <ul><li v-for="error in errors" :key="error">{{ error }}</li></ul>
    </div>
    <p v-if="!entries.length && !malformed" class="ui-muted empty">No structured actions. Existing description text stays unchanged.</p>
    <fieldset v-for="(entry, index) in entries" :key="String(entry.id || index)" class="entry ui-divider" :disabled="disabled || malformed" :aria-describedby="errors.length ? `${id}-errors` : undefined">
      <legend>{{ typeof entry.name === 'string' && entry.name.trim() ? entry.name : `New entry ${index + 1}` }}</legend>
      <div class="entry-heading">
        <label><span class="ui-label">Name</span><input class="ui-underline-input" v-model="entry.name" :name="`action-${index}-name`" required @input="publish" /></label>
        <label class="cost"><span class="ui-label">Fear cost</span><input class="ui-underline-input" v-model="entry.fearCost" :name="`action-${index}-fearCost`" type="number" min="0" max="12" step="1" required @input="publish" /></label>
      </div>
      <div class="entry-grid">
        <label><span class="ui-label">Type</span>
          <select class="ui-underline-input" v-model="entry.type" :name="`action-${index}-type`" @change="changeType(entry)">
            <option v-for="type in types" :key="type" :value="type">{{ type }}</option>
          </select>
        </label>
        <label><span class="ui-label">Trigger</span><input class="ui-underline-input" v-model="entry.trigger" :name="`action-${index}-trigger`" placeholder="When does this apply?" @input="publish" /></label>
      </div>
      <p v-if="entry.type === 'passive'" class="ui-help hint">Passive — reference only. No Fear is spent. Add a When or steps to make it do something.</p>
      <div v-if="entry.type === 'attack'" class="entry-grid attack-fields">
        <label><span class="ui-label">Attack modifier</span><input class="ui-underline-input" v-model="entry.modifier" :name="`action-${index}-modifier`" type="number" step="1" required @input="publish" /></label>
        <label><span class="ui-label">Damage</span><input class="ui-underline-input" v-model="entry.damage" :name="`action-${index}-damage`" placeholder="2d6+3" required @input="publish" /></label>
        <label><span class="ui-label">Damage type</span><select class="ui-underline-input" v-model="entry.damageType" :name="`action-${index}-damageType`" @change="publish"><option value="physical">Physical</option><option value="magic">Magic</option></select></label>
        <label><span class="ui-label">Range</span><input class="ui-underline-input" v-model="entry.range" :name="`action-${index}-range`" :list="`${id}-${index}-ranges`" placeholder="melee, close, far…" @input="publish" /><datalist :id="`${id}-${index}-ranges`"><option v-for="range in ATTACK_RANGES" :key="range" :value="range" /></datalist></label>
      </div>
      <label><span class="ui-label">Description</span><textarea class="ui-writing" v-model="entry.description" :name="`action-${index}-description`" rows="3" @input="publish" /></label>
      <div class="rules">
        <div v-if="entry.when !== undefined" class="rule-line">
          <span class="ui-label rule-key">When</span>
          <div class="rule-body">
            <div v-for="(t, k) in triggers(entry)" :key="k" class="trigger">
              <select class="ui-underline-input" :value="t.who ?? 'self'" aria-label="Whose event" @change="setTrigger(entry, k, { who: text($event) })"><option value="self">this adversary</option><option value="ally">another adversary</option><option value="enemy">a PC</option><option value="any">anyone</option></select>
              <select class="ui-underline-input" :value="t.on" aria-label="Event" @change="setTrigger(entry, k, { on: text($event) })"><option v-for="e in EVENTS" :key="e.on" :value="e.on">{{ e.label }}</option></select>
              <FeaturePredicateInput v-if="t.if !== undefined" :model-value="t.if as never" event @update:model-value="value => setTrigger(entry, k, { if: value })" />
              <button v-if="t.if !== undefined" type="button" class="line-remove" aria-label="Remove trigger condition" @click="setTrigger(entry, k, { if: undefined })"><X :size="12" /></button>
              <button v-else type="button" class="ui-text-btn small" @click="setTrigger(entry, k, { if: 'target:pc' })">+ if</button>
              <button type="button" class="line-remove" :aria-label="`Remove trigger ${k + 1}`" @click="setTrigger(entry, k, null)"><X :size="13" /></button>
            </div>
            <button type="button" class="ui-text-btn small" @click="entry.when = [...triggers(entry), { on: 'attack.hit', who: 'self' }]; publish()">or when…</button>
          </div>
        </div>
        <div v-if="entry.uses !== undefined" class="rule-line">
          <span class="ui-label rule-key">Uses</span>
          <div class="rule-body">
            <input class="ui-underline-input tiny" type="number" min="1" max="20" :value="(entry.uses as Record<string, number>).max" aria-label="Uses per fight" @change="patch(entry, 'uses', { max: num($event) ?? 1 })" />
            <span>{{ (entry.uses as Record<string, number>).max === 1 ? 'time' : 'times' }} per fight</span>
          </div>
          <button type="button" class="line-remove" aria-label="Remove uses" @click="removeLine(entry, 'uses')"><X :size="13" /></button>
        </div>
        <div v-if="entry.if !== undefined" class="rule-line">
          <span class="ui-label rule-key">Only</span>
          <div class="rule-body"><FeaturePredicateInput :model-value="entry.if as never" @update:model-value="value => { entry.if = value; publish() }" /></div>
          <button type="button" class="line-remove" aria-label="Remove only if" @click="removeLine(entry, 'if')"><X :size="13" /></button>
        </div>
        <div v-if="entry.cost !== undefined" class="rule-line">
          <span class="ui-label rule-key">Cost</span>
          <div class="rule-body">
            <label class="inline">mark <input class="ui-underline-input tiny" type="number" min="0" max="12" :value="(entry.cost as Record<string, number>).stress ?? ''" aria-label="Stress cost" @change="patch(entry, 'cost', { stress: num($event) })" /> Stress</label>
            <label class="inline">mark <input class="ui-underline-input tiny" type="number" min="0" max="12" :value="(entry.cost as Record<string, number>).hp ?? ''" aria-label="HP cost" @change="patch(entry, 'cost', { hp: num($event) })" /> HP</label>
            <span class="ui-help">Fear cost is above</span>
          </div>
          <button type="button" class="line-remove" aria-label="Remove cost" @click="removeLine(entry, 'cost')"><X :size="13" /></button>
        </div>
        <div v-if="entry.targets !== undefined" class="rule-line">
          <span class="ui-label rule-key">Targets</span>
          <div class="rule-body">
            <select class="ui-underline-input" :value="(entry.targets as Record<string, unknown>).pick" aria-label="How many targets" @change="patch(entry, 'targets', { pick: text($event) })"><option value="one">one</option><option value="many">several</option><option value="all">all</option><option value="none">none</option></select>
            <input v-if="(entry.targets as Record<string, unknown>).pick === 'many'" class="ui-underline-input tiny" type="number" min="1" max="30" :value="(entry.targets as Record<string, unknown>).count ?? ''" aria-label="At most" placeholder="max" @change="patch(entry, 'targets', { count: num($event) })" />
            <select class="ui-underline-input" :value="(entry.targets as Record<string, unknown>).side ?? 'any'" aria-label="Which side" @change="patch(entry, 'targets', { side: text($event) })"><option value="pc">PCs</option><option value="adversary">adversaries</option><option value="any">anyone</option></select>
            <label class="inline">within <input class="ui-underline-input range" :value="(entry.targets as Record<string, unknown>).range ?? ''" :list="`${id}-target-ranges`" aria-label="Range" placeholder="range" @change="patch(entry, 'targets', { range: text($event).trim() || undefined })" /></label>
            <datalist :id="`${id}-target-ranges`"><option v-for="range in ATTACK_RANGES" :key="range" :value="range" /></datalist>
          </div>
          <button type="button" class="line-remove" aria-label="Remove targets" @click="removeLine(entry, 'targets')"><X :size="13" /></button>
        </div>
        <div v-if="entry.check !== undefined" class="rule-line">
          <span class="ui-label rule-key">Roll</span>
          <div class="rule-body">
            <span>each target makes</span>
            <select class="ui-underline-input" :value="(entry.check as Record<string, unknown>).trait" aria-label="Trait" @change="patch(entry, 'check', { trait: text($event) })"><option v-for="t in TRAITS" :key="t" :value="t">{{ t }}</option></select>
            <span>reaction roll</span>
            <input class="ui-underline-input tiny" type="number" min="1" max="40" :value="(entry.check as Record<string, unknown>).difficulty ?? ''" aria-label="Difficulty" placeholder="diff." @change="patch(entry, 'check', { difficulty: num($event) })" />
          </div>
          <button type="button" class="line-remove" aria-label="Remove reaction roll" @click="removeLine(entry, 'check')"><X :size="13" /></button>
        </div>
        <div class="rule-line">
          <span class="ui-label rule-key">Then</span>
          <div class="rule-body"><FeatureStepsEditor :model-value="(Array.isArray(entry.steps) ? entry.steps : []) as never" @update:model-value="(steps: unknown[]) => setSteps(entry, steps)" /></div>
        </div>
        <div class="add-lines">
          <template v-for="(label, key) in LINE_LABELS" :key="key">
            <button v-if="entry[key] === undefined" type="button" class="ui-chip add-line" @click="addLine(entry, key)">+ {{ label }}</button>
          </template>
        </div>
        <FeatureLines v-if="preview(entry).length" class="preview" aria-label="What this does" :lines="preview(entry)" />
      </div>
      <button type="button" class="ui-text-btn danger remove" :aria-label="`Remove ${entry.name || `entry ${index + 1}`}`" @click="remove(index)">Remove entry</button>
    </fieldset>
    <button type="button" class="ui-btn-outline add" :disabled="disabled || malformed" :aria-describedby="`${id}-add-hint`" @click="add">Add action or feature</button>
    <span :id="`${id}-add-hint`" class="ui-help hint">Attack, action, reaction, or passive</span>
  </div>
</template>

<style scoped>
/* each entry is an open row with a hairline below; shared looks live in assets/css/ui.css */
.action-editor { display: grid; gap: 10px; font-family: var(--font-body); min-width: 0; }
.entry { min-width: 0; margin: 0; padding: 12px 0 16px 14px; border: 0; border-left: 1px solid var(--encounter-accent, var(--red)); display: grid; gap: 12px; }
legend { float: left; width: 100%; padding: 0; font-family: var(--font-display); font-size: 17px; font-weight: 400; color: var(--text-primary); overflow-wrap: anywhere; }
.entry-heading { display: grid; grid-template-columns: minmax(0, 1fr) 85px; gap: 16px; }
.entry-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; }
.cost .ui-label { color: var(--encounter-accent, var(--red)); }
.cost input { font-variant-numeric: tabular-nums; }
label { display: grid; gap: 4px; min-width: 0; }
select { text-transform: capitalize; cursor: pointer; }
.ui-writing { min-height: 72px; font-size: 15px; }
button { justify-self: start; }
.remove { justify-self: end; font-size: 12px; }
.action-errors { padding: 2px 0 2px 14px; border-left: 2px solid var(--red); color: var(--text-primary); font-size: 12px; }
.action-errors ul { margin: 6px 0 0; padding-left: 18px; }
input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid var(--encounter-accent, var(--red)); outline-offset: 2px; }
:disabled { opacity: .6; }
.rules { display: grid; gap: 8px; padding-top: 4px; }
.rule-line { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; align-items: start; gap: 4px 10px; }
.rule-key { padding-top: 8px; color: var(--accent); }
.rule-body { display: flex; flex-wrap: wrap; align-items: end; gap: 4px 10px; min-width: 0; font-size: 13px; color: var(--text-secondary); }
.rule-body > select, .rule-body > input, .inline input, .trigger select { width: auto; min-width: 0; text-transform: none; }
.rule-body select option { background: var(--bg-secondary); }
.trigger { display: flex; flex-wrap: wrap; align-items: end; gap: 4px 10px; width: 100%; }
.inline { display: inline-flex; align-items: end; gap: 6px; }
.tiny { width: 56px; font-variant-numeric: tabular-nums; }
.range { width: 100px; }
.small { font-size: 12px; }
.line-remove { width: 22px; height: 22px; margin-top: 4px; padding: 0; display: inline-grid; place-items: center; background: none; border: none; color: var(--text-muted); cursor: pointer; }
.line-remove:hover { color: var(--red); }
.add-lines { display: flex; flex-wrap: wrap; gap: 6px; padding-left: 74px; }
.add-line { cursor: pointer; background: none; font-size: 11px; }
.add-line:hover { color: var(--accent); border-color: var(--accent); }
.preview { margin: 4px 0 0 74px; padding-top: 6px; font-size: 12px; }
@media (max-width: 420px) { .entry-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
