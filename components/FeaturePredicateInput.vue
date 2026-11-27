<script setup lang="ts">
import type { FeaturePredicate } from '~/types/encounterActions'
import { describePredicate } from '~/utils/encounterActions'

// one fact, optionally negated; anything more complex (and/or) is shown read-only and edited in the note
const props = defineProps<{ modelValue?: FeaturePredicate; event?: boolean; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: FeaturePredicate] }>()

const FACTS = [
  { base: 'target:pc', label: 'the target is a PC' },
  { base: 'target:adversary', label: 'the target is an adversary' },
  { base: 'target:condition', label: 'the target is…', arg: 'Vulnerable' },
  { base: 'target:hp:half', label: 'the target is at half HP or less' },
  { base: 'source:hp:marked', label: 'this adversary has been hit (marked HP)' },
  { base: 'source:hp:half', label: 'this adversary is at half HP or less' },
  { base: 'source:stress:full', label: 'this adversary is out of Stress' },
  { base: 'source:condition', label: 'this adversary is…', arg: 'Hidden' },
  { base: 'event:severity', label: 'the damage is…', arg: 'severe', choices: ['minor', 'major', 'severe'] },
] as const

const parsed = computed(() => {
  let value = props.modelValue
  let negate = false
  if (value && typeof value === 'object' && 'not' in value) { negate = true; value = value.not }
  if (typeof value !== 'string') return value === undefined ? { fact: FACTS[0], arg: '', negate } : null
  const fact = FACTS.find(f => 'arg' in f ? value.startsWith(`${f.base}:`) : value === f.base)
  if (!fact) return null
  return { fact, arg: 'arg' in fact ? (value as string).slice(fact.base.length + 1) : '', negate }
})
const facts = computed(() => FACTS.filter(f => props.event || !f.base.startsWith('event:')))

function publish(base: string, arg: string, negate: boolean) {
  const fact = FACTS.find(f => f.base === base)!
  const text = 'arg' in fact ? `${base}:${(arg || fact.arg).trim().toLowerCase()}` : base
  emit('update:modelValue', negate ? { not: text } : text)
}
const value = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value
</script>

<template>
  <span v-if="parsed" class="predicate">
    <select class="ui-underline-input" :value="parsed.negate ? 'not' : 'is'" aria-label="Is or is not" :disabled="disabled" @change="publish(parsed.fact.base, parsed.arg, value($event) === 'not')">
      <option value="is">if</option><option value="not">unless</option>
    </select>
    <select class="ui-underline-input" :value="parsed.fact.base" aria-label="Condition" :disabled="disabled" @change="publish(value($event), '', parsed.negate)">
      <option v-for="f in facts" :key="f.base" :value="f.base">{{ f.label }}</option>
    </select>
    <select v-if="'choices' in parsed.fact" class="ui-underline-input" :value="parsed.arg" aria-label="Severity" :disabled="disabled" @change="publish(parsed.fact.base, value($event), parsed.negate)">
      <option v-for="c in parsed.fact.choices" :key="c" :value="c">{{ c }}</option>
    </select>
    <input v-else-if="'arg' in parsed.fact" class="ui-underline-input arg" :value="parsed.arg" list="feature-conditions" aria-label="Condition name" :disabled="disabled" @change="publish(parsed.fact.base, value($event), parsed.negate)" />
    <datalist id="feature-conditions"><option value="vulnerable" /><option value="restrained" /><option value="hidden" /></datalist>
  </span>
  <span v-else class="predicate custom ui-help">if {{ describePredicate(modelValue!) }} <em>(edit in the note)</em></span>
</template>

<style scoped>
.predicate { display: inline-flex; flex-wrap: wrap; align-items: end; gap: 4px 8px; }
.predicate select, .predicate input { width: auto; min-width: 0; text-transform: none; }
.predicate select option { background: var(--bg-secondary); }
.arg { width: 110px; }
.custom em { color: var(--text-muted); }
</style>
