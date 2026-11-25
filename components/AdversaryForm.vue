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
    <input v-model="name" class="name-input" placeholder="Adversary name" autofocus />
    <label>HP<input v-model.number="maxHp" type="number" min="0" /></label>
    <label>Stress<input v-model.number="maxStress" type="number" min="0" /></label>
    <label>Armor<input v-model.number="armorSlots" type="number" min="0" /></label>
    <label>Evasion<input v-model.number="evasion" type="number" min="0" /></label>
    <label>Major<input v-model.number="thresholdMajor" type="number" min="0" /></label>
    <label>Severe<input v-model.number="thresholdSevere" type="number" min="0" /></label>
    <input v-model="notes" class="features-input" placeholder="Feature cues or notes" @keydown.enter="submit" />
    <div class="form-actions">
      <button class="cancel" @click="emit('cancel')">Cancel</button>
      <button class="save" :disabled="!name.trim()" @click="submit">{{ submitLabel }}</button>
    </div>
  </div>
</template>

<style scoped>
.adversary-form {
  display: grid; grid-template-columns: minmax(160px, 1fr) repeat(6, 70px);
  gap: 7px; padding: 10px 0; border-top: 1px solid var(--border);
}
label { display: flex; flex-direction: column; gap: 3px; color: var(--text-muted); font-size: 8px; }
input { min-width: 0; padding: 6px 7px; font-size: 10px; }
.name-input { align-self: end; }
.features-input { grid-column: 1 / -1; }
.form-actions { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 7px; }
.form-actions button { padding: 5px 9px; font-size: 10px; }
.cancel { border-color: transparent; background: none; color: var(--text-muted); }
.save { color: var(--accent); border-color: var(--accent-border); background: var(--accent-bg); }
@media (max-width: 900px) {
  .adversary-form { grid-template-columns: repeat(3, 1fr); }
  .name-input, .features-input, .form-actions { grid-column: 1 / -1; }
}
</style>
