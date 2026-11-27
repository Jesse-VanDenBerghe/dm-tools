<script setup lang="ts">
import { X } from '@lucide/vue'
import type { FeatureStep } from '~/types/encounterActions'

defineOptions({ name: 'FeatureStepsEditor' })
type Draft = Record<string, unknown> & { do: FeatureStep['do'] }
const props = withDefaults(defineProps<{ modelValue: Draft[] | FeatureStep[]; depth?: number; disabled?: boolean }>(), { depth: 0, disabled: false })
// drafts may be half-filled while editing; readSteps validates them where they are used
const emit = defineEmits<{ 'update:modelValue': [steps: FeatureStep[]] }>()

// the table-side escape hatches come first: anything the app can't model is one click away
const KINDS: Array<{ kind: FeatureStep['do']; label: string; branch?: boolean }> = [
  { kind: 'ask', label: 'Remind me' }, { kind: 'note', label: 'Note' },
  { kind: 'damage', label: 'Deal damage' }, { kind: 'mark', label: 'Mark' }, { kind: 'clear', label: 'Clear' },
  { kind: 'fear', label: 'Fear' }, { kind: 'condition', label: 'Condition' }, { kind: 'summon', label: 'Summon' },
  { kind: 'spotlight', label: 'Spotlight' }, { kind: 'defeat', label: 'Defeat' }, { kind: 'stop', label: 'Stop the attack' },
  { kind: 'onHit', label: 'On a hit', branch: true }, { kind: 'onMiss', label: 'On a miss', branch: true },
  { kind: 'onSuccess', label: 'On a success', branch: true }, { kind: 'onFail', label: 'On a failure', branch: true },
  { kind: 'if', label: 'If…', branch: true }, { kind: 'choose', label: 'Choose', branch: true },
]
// the form nests two levels; deeper trees are edited in the note
const kinds = computed(() => KINDS.filter(k => !k.branch || props.depth < 2))
const adversaries = ref<Array<{ slug: string; name: string }>>([])
onMounted(async () => {
  if (props.depth) return
  try {
    const list = await $fetch<Array<{ slug: string; data?: { name?: string } }>>('/api/vault/entities', { query: { type: 'adversary' } })
    adversaries.value = list.map(e => ({ slug: e.slug, name: e.data?.name ?? e.slug }))
  } catch { /* the summon field falls back to typing a slug */ }
})
const adversaryList = inject<Ref<Array<{ slug: string; name: string }>>>('featureAdversaries', adversaries)
if (!props.depth) provide('featureAdversaries', adversaries)

function defaults(kind: FeatureStep['do']): Draft {
  switch (kind) {
    case 'damage': return { do: kind, who: 'targets', amount: '1d6', type: 'physical' }
    case 'mark': case 'clear': return { do: kind, what: 'stress', who: 'targets', amount: 1 }
    case 'fear': return { do: kind, amount: 1 }
    case 'condition': return { do: kind, who: 'targets', add: 'Vulnerable' }
    case 'summon': return { do: kind, slug: adversaryList.value[0]?.slug ?? '', count: 1 }
    case 'spotlight': return { do: kind, who: 'targets' }
    case 'defeat': return { do: kind, who: 'targets' }
    case 'if': return { do: kind, test: 'target:condition:vulnerable', then: [] }
    case 'choose': return { do: kind, prompt: '', options: [{ label: 'Yes', then: [] }, { label: 'No', then: [] }] }
    case 'ask': return { do: kind, prompt: '' }
    case 'note': return { do: kind, text: '' }
    case 'stop': return { do: kind }
    default: return { do: kind, then: [] }
  }
}
const list = () => (props.modelValue as Draft[]).map(step => ({ ...step }))
const publish = (next: Draft[]) => emit('update:modelValue', next as unknown as FeatureStep[])
function update(index: number, patch: Record<string, unknown>) {
  const next = list()
  next[index] = { ...next[index]!, ...patch }
  publish(next)
}
const add = (kind: FeatureStep['do']) => publish([...list(), defaults(kind)])
const remove = (index: number) => publish(list().filter((_, i) => i !== index))
const changeKind = (index: number, kind: FeatureStep['do']) => { const next = list(); next[index] = defaults(kind); publish(next) }
// '3' -> 3, '2d6+1' stays dice text
const amount = (text: string) => (/^-?\d+$/.test(text.trim()) ? Number(text) : text.trim())
const value = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value
const options = (step: Draft) => (step.options as Array<{ label: string; then: Draft[] }>) ?? []
function updateOption(index: number, option: number, patch: Record<string, unknown>) {
  const next = options(list()[index]!).map((o, i) => (i === option ? { ...o, ...patch } : o))
  update(index, { options: next })
}
const adding = ref('')
</script>

<template>
  <div class="steps" :class="{ nested: depth > 0 }">
    <div v-for="(step, i) in (modelValue as Draft[])" :key="i" class="step">
      <div class="step-row">
        <select class="ui-underline-input kind" :value="step.do" aria-label="Step" :disabled="disabled" @change="changeKind(i, value($event) as FeatureStep['do'])">
          <option v-for="k in KINDS" :key="k.kind" :value="k.kind">{{ k.label }}</option>
        </select>
        <template v-if="step.do === 'damage'">
          <select class="ui-underline-input" :value="step.who" aria-label="Who" :disabled="disabled" @change="update(i, { who: value($event) })"><option value="targets">to each target</option><option value="source">to this adversary</option></select>
          <input class="ui-underline-input amount" :value="step.amount" aria-label="Damage" placeholder="2d6+3" :disabled="disabled" @change="update(i, { amount: amount(value($event)) })" />
          <select class="ui-underline-input" :value="step.type ?? ''" aria-label="Damage type" :disabled="disabled" @change="update(i, { type: value($event) || undefined })"><option value="physical">physical</option><option value="magic">magic</option><option value="">untyped</option></select>
        </template>
        <template v-else-if="step.do === 'mark' || step.do === 'clear'">
          <input class="ui-underline-input amount" :value="step.amount ?? 1" aria-label="Amount" :disabled="disabled" @change="update(i, { amount: amount(value($event)) })" />
          <select class="ui-underline-input" :value="step.what" aria-label="What" :disabled="disabled" @change="update(i, { what: value($event) })"><option value="stress">Stress</option><option value="hp">HP</option><option value="armor">Armor Slot</option></select>
          <select class="ui-underline-input" :value="step.who" aria-label="Who" :disabled="disabled" @change="update(i, { who: value($event) })"><option value="targets">on each target</option><option value="source">on this adversary</option></select>
        </template>
        <template v-else-if="step.do === 'fear'">
          <select class="ui-underline-input" :value="Number(step.amount) < 0 ? 'spend' : 'gain'" aria-label="Gain or spend" :disabled="disabled" @change="update(i, { amount: (value($event) === 'spend' ? -1 : 1) * Math.abs(Number(step.amount) || 1) })"><option value="gain">gain</option><option value="spend">spend</option></select>
          <input class="ui-underline-input amount" type="number" min="1" max="12" :value="Math.abs(Number(step.amount) || 1)" aria-label="Amount" :disabled="disabled" @change="update(i, { amount: (Number(step.amount) < 0 ? -1 : 1) * Math.abs(Number(value($event)) || 1) })" />
        </template>
        <template v-else-if="step.do === 'condition'">
          <select class="ui-underline-input" :value="step.who" aria-label="Who" :disabled="disabled" @change="update(i, { who: value($event) })"><option value="targets">each target</option><option value="source">this adversary</option></select>
          <input class="ui-underline-input name" :value="step.add ?? ''" list="feature-step-conditions" aria-label="Becomes" placeholder="becomes…" :disabled="disabled" @change="update(i, { add: value($event).trim() || undefined })" />
          <input class="ui-underline-input name" :value="step.remove ?? ''" list="feature-step-conditions" aria-label="Loses" placeholder="loses…" :disabled="disabled" @change="update(i, { remove: value($event).trim() || undefined })" />
        </template>
        <template v-else-if="step.do === 'summon'">
          <input class="ui-underline-input amount" :value="step.count" aria-label="How many" :disabled="disabled" @change="update(i, { count: amount(value($event)) })" />
          <select v-if="adversaryList.length" class="ui-underline-input" :value="step.slug" aria-label="Adversary" :disabled="disabled" @change="update(i, { slug: value($event) })">
            <option v-for="a in adversaryList" :key="a.slug" :value="a.slug">{{ a.name }}</option>
          </select>
          <input v-else class="ui-underline-input" :value="step.slug" aria-label="Adversary slug" placeholder="adversary-slug" :disabled="disabled" @change="update(i, { slug: value($event).trim() })" />
        </template>
        <select v-else-if="step.do === 'spotlight' || step.do === 'defeat'" class="ui-underline-input" :value="step.who" aria-label="Who" :disabled="disabled" @change="update(i, { who: value($event) })"><option value="targets">the targets</option><option value="source">this adversary</option></select>
        <FeaturePredicateInput v-else-if="step.do === 'if'" :model-value="step.test as never" :disabled="disabled" @update:model-value="test => update(i, { test })" />
        <input v-else-if="step.do === 'choose' || step.do === 'ask'" class="ui-underline-input wide" :value="step.prompt" :aria-label="step.do === 'ask' ? 'Reminder' : 'Question'" :placeholder="step.do === 'ask' ? 'What to remind you of, e.g. She flees to the ledge' : 'Question, e.g. Can the target mark an Armor Slot?'" :disabled="disabled" @change="update(i, { prompt: value($event) })" />
        <input v-else-if="step.do === 'note'" class="ui-underline-input wide" :value="step.text" aria-label="Note" placeholder="Shown on the timeline" :disabled="disabled" @change="update(i, { text: value($event) })" />
        <button type="button" class="remove" :aria-label="`Remove step ${i + 1}`" :disabled="disabled" @click="remove(i)"><X :size="13" /></button>
      </div>
      <template v-if="step.do === 'choose'">
        <div v-for="(option, k) in options(step)" :key="k" class="option">
          <input class="ui-underline-input option-label" :value="option.label" aria-label="Option" :disabled="disabled" @change="updateOption(i, k, { label: value($event) })" />
          <button v-if="options(step).length > 2" type="button" class="remove" :aria-label="`Remove option ${k + 1}`" :disabled="disabled" @click="update(i, { options: options(step).filter((_, n) => n !== k) })"><X :size="12" /></button>
          <FeatureStepsEditor :model-value="option.then" :depth="depth + 1" :disabled="disabled" @update:model-value="then => updateOption(i, k, { then })" />
        </div>
        <button type="button" class="ui-text-btn small" :disabled="disabled" @click="update(i, { options: [...options(step), { label: `Option ${options(step).length + 1}`, then: [] }] })">Add option</button>
      </template>
      <FeatureStepsEditor v-else-if="'then' in step" :model-value="(step.then as Draft[])" :depth="depth + 1" :disabled="disabled" @update:model-value="then => update(i, { then })" />
      <template v-if="step.do === 'if'">
        <template v-if="Array.isArray(step.else)">
          <span class="ui-label otherwise">Otherwise</span>
          <FeatureStepsEditor :model-value="(step.else as Draft[])" :depth="depth + 1" :disabled="disabled" @update:model-value="steps => update(i, { else: steps.length ? steps : undefined })" />
        </template>
        <button v-else type="button" class="ui-text-btn small" :disabled="disabled" @click="update(i, { else: [] })">Add otherwise</button>
      </template>
    </div>
    <select v-model="adding" class="ui-underline-input add-step" aria-label="Add step" :disabled="disabled" @change="adding && add(adding as FeatureStep['do']); adding = ''">
      <option value="">{{ depth ? '+ step' : '+ Add step' }}</option>
      <option v-for="k in kinds" :key="k.kind" :value="k.kind">{{ k.label }}</option>
    </select>
    <datalist id="feature-step-conditions"><option value="Vulnerable" /><option value="Restrained" /><option value="Hidden" /></datalist>
  </div>
</template>

<style scoped>
.steps { display: grid; gap: 6px; justify-items: start; min-width: 0; }
.nested { padding-left: 14px; margin: 2px 0 4px 6px; border-left: 1px solid var(--accent-line); }
.step { display: grid; gap: 4px; min-width: 0; width: 100%; }
.step-row, .option { display: flex; flex-wrap: wrap; align-items: end; gap: 4px 10px; min-width: 0; }
.option { display: grid; grid-template-columns: auto auto; justify-content: start; padding-left: 8px; }
.option > :deep(.steps) { grid-column: 1 / -1; }
.step-row select, .step-row input, .option input { width: auto; min-width: 0; text-transform: none; }
.step-row select option, .add-step option { background: var(--bg-secondary); }
.kind { color: var(--accent); }
.step-row .amount { width: 72px; font-variant-numeric: tabular-nums; }
.step-row .name { width: 120px; }
.step-row .wide { flex: 1 1 260px; }
.option .option-label { width: 180px; font-style: italic; }
.otherwise { margin-top: 2px; }
.remove { width: 22px; height: 22px; padding: 0; display: inline-grid; place-items: center; background: none; border: none; color: var(--text-muted); cursor: pointer; }
.remove:hover { color: var(--red); }
.add-step { width: auto; color: var(--text-muted); font-size: 12px; text-transform: none; border-bottom-color: transparent; }
.add-step:hover, .add-step:focus-visible { color: var(--accent); }
.small { font-size: 12px; }
</style>
