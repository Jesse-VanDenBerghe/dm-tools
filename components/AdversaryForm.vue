<script setup lang="ts">
import type { AdversaryInput } from '~/types/daggerheart'

withDefaults(defineProps<{
  submitLabel?: string
}>(), {
  submitLabel: 'Add adversary',
})

const emit = defineEmits<{
  submit: [input: AdversaryInput]
  cancel: []
}>()

const name = ref('')
const maxHp = ref(6)
const maxStress = ref(3)
const armorSlots = ref(0)
const evasion = ref(10)
const thresholdMajor = ref(6)
const thresholdSevere = ref(10)
const notes = ref('')

function submit() {
  if (!name.value.trim()) return
  emit('submit', {
    name: name.value.trim(),
    maxHp: Math.max(0, maxHp.value),
    maxStress: Math.max(0, maxStress.value),
    armorSlots: Math.max(0, armorSlots.value),
    evasion: Math.max(0, evasion.value),
    thresholdMajor: Math.max(0, thresholdMajor.value),
    thresholdSevere: Math.max(Math.max(0, thresholdMajor.value), thresholdSevere.value),
    notes: notes.value.trim(),
  })
  name.value = ''
  notes.value = ''
}
</script>

<template>
  <div class="adversary-form">
    <label class="name-field"><span class="ui-label">Name</span><input v-model="name" class="ui-underline-input name-input" placeholder="Adversary name" autofocus /></label>
    <label><span class="ui-label">HP</span><input v-model.number="maxHp" class="ui-underline-input" type="number" min="0" /></label>
    <label><span class="ui-label">Stress</span><input v-model.number="maxStress" class="ui-underline-input" type="number" min="0" /></label>
    <label><span class="ui-label">Armor</span><input v-model.number="armorSlots" class="ui-underline-input" type="number" min="0" /></label>
    <label><span class="ui-label">Evasion</span><input v-model.number="evasion" class="ui-underline-input" type="number" min="0" /></label>
    <label><span class="ui-label">Major</span><input v-model.number="thresholdMajor" class="ui-underline-input" type="number" min="0" /></label>
    <label><span class="ui-label">Severe</span><input v-model.number="thresholdSevere" class="ui-underline-input" type="number" min="0" /></label>
    <input v-model="notes" class="ui-underline-input features-input" placeholder="Feature cues or notes" @keydown.enter="submit" />
    <div class="form-actions">
      <button class="ui-text-btn cancel" @click="emit('cancel')">Cancel</button>
      <button class="ui-btn-outline save" :disabled="!name.trim()" @click="submit">{{ submitLabel }}</button>
    </div>
  </div>
</template>

<style scoped>
/* one open row of fields under a hairline; shared looks live in assets/css/ui.css */
.adversary-form {
  display: grid; grid-template-columns: minmax(160px, 1fr) repeat(6, 64px);
  gap: 12px 14px; padding: 14px 0; border-top: 1px solid var(--accent-line);
}
label { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
input[type="number"] { font-variant-numeric: tabular-nums; }
.features-input { grid-column: 1 / -1; }
.form-actions { grid-column: 1 / -1; display: flex; justify-content: flex-end; align-items: center; gap: 16px; }
@media (max-width: 900px) {
  .adversary-form { grid-template-columns: repeat(3, 1fr); }
  .name-field, .features-input, .form-actions { grid-column: 1 / -1; }
}
</style>
