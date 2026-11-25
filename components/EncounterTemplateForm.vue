<script setup lang="ts">
import { computed, reactive, ref, useId, watch } from 'vue'
import { ADVERSARY_ROLES, ENVIRONMENT_TYPES, ATTACK_RANGES } from '~/types/daggerheart'

const props = withDefaults(defineProps<{
  entityType: 'adversary' | 'environment'
  initialData?: Record<string, unknown>
  initialBody?: string
  saving?: boolean
  submitLabel?: string
  lockName?: boolean
}>(), { initialBody: '', saving: false, submitLabel: 'Save template' })

const emit = defineEmits<{
  submit: [value: { data: Record<string, unknown>; body: string }]
  cancel: []
}>()

const defaults = {
  name: '', tier: 1, role: 'standard', difficulty: 10, maxHp: 6, maxStress: 3,
  thresholdMajor: 6, thresholdSevere: 10, attackModifier: 0, attackName: '',
  attackRange: 'melee', attackDamage: '', attackDamageType: 'physical', attackFearCost: 1,
  motivesTactics: '', experiences: '', environmentType: 'traversal',
  impulses: '', potentialAdversaries: '',
}
type Field = keyof typeof defaults
const form = reactive<Record<Field, string | number>>({ ...defaults })
const body = ref('')
const actions = ref<unknown>([])
const actionEditor = ref<{ validate: () => import('~/types/encounterActions').EncounterAction[] | null } | null>(null)
const errors = ref<Partial<Record<Field, string>>>({})
const id = useId()
const isAdversary = computed(() => props.entityType === 'adversary')
const numericFields = computed<Array<{ key: Field; label: string; min: number; max?: number }>>(() => [
  { key: 'tier' as Field, label: 'Tier', min: 1, max: 4 },
  { key: 'difficulty' as Field, label: 'Difficulty', min: 0 },
  ...(isAdversary.value ? [
    { key: 'maxHp' as Field, label: 'HP', min: 0 },
    { key: 'maxStress' as Field, label: 'Stress', min: 0 },
    { key: 'thresholdMajor' as Field, label: 'Major threshold', min: 0 },
    { key: 'thresholdSevere' as Field, label: 'Severe threshold', min: 0 },
  ] : []),
])

watch(() => [props.initialData, props.initialBody, props.entityType] as const, () => {
  for (const key of Object.keys(defaults) as Field[]) {
    const value = props.initialData?.[key]
    form[key] = value === undefined || (value === null && key !== 'attackFearCost') ? defaults[key] : String(value)
  }
  body.value = props.initialBody
  actions.value = props.initialData?.actions === undefined ? [] : props.initialData.actions
  errors.value = {}
}, { immediate: true })

function submit() {
  if (props.saving) return
  const nextErrors: Partial<Record<Field, string>> = {}
  if (!String(form.name).trim()) nextErrors.name = 'Enter a name.'
  for (const field of numericFields.value) {
    const value = Number(form[field.key])
    if (String(form[field.key]).trim() === '' || !Number.isSafeInteger(value)
      || value < field.min || (field.max !== undefined && value > field.max)) {
      nextErrors[field.key] = field.key === 'tier'
        ? 'Tier must be an integer from 1 to 4.'
        : `${field.label} must be a nonnegative integer.`
    }
  }
  if (isAdversary.value) {
    const attackFearCost = Number(form.attackFearCost)
    if (String(form.attackFearCost).trim() === '' || !Number.isSafeInteger(attackFearCost)
      || attackFearCost < 0 || attackFearCost > 12) {
      nextErrors.attackFearCost = 'Basic attack Fear cost must be an integer from 0 to 12.'
    }
    if (String(form.attackModifier).trim() === '' || !Number.isSafeInteger(Number(form.attackModifier))) {
      nextErrors.attackModifier = 'Attack modifier must be a signed integer.'
    }
    if (!nextErrors.thresholdMajor && !nextErrors.thresholdSevere
      && Number(form.thresholdSevere) < Number(form.thresholdMajor)) {
      nextErrors.thresholdSevere = 'Severe threshold must be at least the major threshold.'
    }
    if (!ADVERSARY_ROLES.some(role => role === String(form.role))) nextErrors.role = 'Choose an adversary role.'
    if (!ATTACK_RANGES.some(range => range === String(form.attackRange))) nextErrors.attackRange = 'Choose an attack range.'
    if (!['physical', 'magic'].includes(String(form.attackDamageType))) {
      nextErrors.attackDamageType = 'Choose physical or magic damage.'
    }
  } else if (!ENVIRONMENT_TYPES.some(type => type === String(form.environmentType))) {
    nextErrors.environmentType = 'Choose an environment type.'
  }
  errors.value = nextErrors
  const validatedActions = actionEditor.value?.validate()
  if (Object.keys(nextErrors).length || !validatedActions) return

  const fields: Field[] = [
    'name', 'tier', 'difficulty',
    ...(isAdversary.value
      ? ['role', 'maxHp', 'maxStress', 'thresholdMajor', 'thresholdSevere', 'attackModifier',
        'attackName', 'attackRange', 'attackDamage', 'attackDamageType', 'attackFearCost', 'motivesTactics', 'experiences'] as Field[]
      : ['environmentType', 'impulses', 'potentialAdversaries'] as Field[]),
  ]
  const numericKeys = new Set([...numericFields.value.map(field => field.key), 'attackModifier', 'attackFearCost'])
  const data = { ...props.initialData }
  for (const key of fields) {
    data[key] = numericKeys.has(key) ? Number(form[key]) : String(form[key]).trim()
  }
  data.actions = validatedActions
  emit('submit', { data, body: body.value })
}
</script>

<template>
  <form class="encounter-form" :class="entityType" novalidate :aria-busy="saving" @submit.prevent="submit">
    <div v-if="Object.keys(errors).length" class="form-error" role="alert">
      <strong>Check the template before saving.</strong>
      <ul><li v-for="(message, key) in errors" :key="key">{{ message }}</li></ul>
    </div>
    <fieldset :disabled="saving">
      <legend>{{ isAdversary ? 'Adversary' : 'Environment' }} identity &amp; stats</legend>
      <div class="identity-grid">
        <label class="wide">
          Name
          <input v-model="form.name" name="name" required :readonly="lockName" :aria-invalid="!!errors.name" :aria-describedby="errors.name ? `${id}-name-error` : undefined" />
          <span v-if="errors.name" :id="`${id}-name-error`" class="field-error">{{ errors.name }}</span>
        </label>
        <label v-if="isAdversary" class="wide">
          Role
          <select v-model="form.role" name="role" :aria-invalid="!!errors.role">
            <option v-for="role in ADVERSARY_ROLES" :key="role" :value="role">{{ role }}</option>
          </select>
        </label>
        <label v-else class="wide">
          Environment type
          <select v-model="form.environmentType" name="environmentType" :aria-invalid="!!errors.environmentType">
            <option v-for="type in ENVIRONMENT_TYPES" :key="type" :value="type">{{ type }}</option>
          </select>
        </label>
      </div>
      <div class="stat-grid">
        <label v-for="field in numericFields" :key="field.key">
          {{ field.label }}
          <input v-model="form[field.key]" :name="field.key" type="number" :min="field.min" :max="field.max" step="1" required
            :aria-invalid="!!errors[field.key]" :aria-describedby="errors[field.key] ? `${id}-${field.key}-error` : undefined" />
          <span v-if="errors[field.key]" :id="`${id}-${field.key}-error`" class="field-error">{{ errors[field.key] }}</span>
        </label>
      </div>
    </fieldset>
    <fieldset v-if="isAdversary" :disabled="saving">
      <legend>Basic attack</legend>
      <p class="hint">Basic attack defaults to 1 Fear and stays separate from structured actions.</p>
      <div class="detail-grid">
        <label>Attack name<input v-model="form.attackName" name="attackName" placeholder="Name of attack" /></label>
        <label class="attack-cost">
          Fear cost
          <input v-model="form.attackFearCost" name="attackFearCost" type="number" min="0" max="12" step="1" required
            :aria-invalid="!!errors.attackFearCost" :aria-describedby="errors.attackFearCost ? `${id}-attack-cost-error` : undefined" />
          <span v-if="errors.attackFearCost" :id="`${id}-attack-cost-error`" class="field-error">{{ errors.attackFearCost }}</span>
        </label>
        <label>
          Attack modifier
          <input v-model="form.attackModifier" name="attackModifier" type="number" step="1" required
            :aria-invalid="!!errors.attackModifier" :aria-describedby="errors.attackModifier ? `${id}-attack-error` : undefined" />
          <span v-if="errors.attackModifier" :id="`${id}-attack-error`" class="field-error">{{ errors.attackModifier }}</span>
        </label>
        <label>Range
          <select v-model="form.attackRange" name="attackRange" :aria-invalid="!!errors.attackRange">
            <option v-for="range in ATTACK_RANGES" :key="range" :value="range">{{ range }}</option>
          </select>
        </label>
        <label>Damage<input v-model="form.attackDamage" name="attackDamage" placeholder="Dice or damage expression" /></label>
        <label>Damage type
          <select v-model="form.attackDamageType" name="attackDamageType" :aria-invalid="!!errors.attackDamageType">
            <option value="physical">Physical</option><option value="magic">Magic</option>
          </select>
        </label>
      </div>
    </fieldset>
    <fieldset :disabled="saving">
      <legend>Structured actions &amp; features</legend>
      <EncounterActionEditor ref="actionEditor" v-model="actions" :disabled="saving" />
    </fieldset>
    <fieldset :disabled="saving">
      <legend>{{ isAdversary ? 'Motives & experience' : 'Environment cues' }}</legend>
      <div class="text-grid">
        <template v-if="isAdversary">
          <label>Motives &amp; tactics<textarea v-model="form.motivesTactics" name="motivesTactics" rows="3" /></label>
          <label>Experiences<textarea v-model="form.experiences" name="experiences" rows="2" placeholder="Experience names and modifiers" /></label>
        </template>
        <template v-else>
          <label>Impulses<textarea v-model="form.impulses" name="impulses" rows="3" /></label>
          <label>Potential adversaries<textarea v-model="form.potentialAdversaries" name="potentialAdversaries" rows="3" placeholder="Names, [[links]], or encounter notes" /></label>
        </template>
        <label>
          Features &amp; description
          <span class="hint">Markdown supported. Existing prose is preserved, not converted into structured actions.</span>
          <textarea v-model="body" name="body" class="features" rows="12" placeholder="Describe the encounter.&#10;&#10;### Feature name — Passive / Action / Reaction&#10;Describe its trigger and effect." />
        </label>
      </div>
    </fieldset>
    <div class="form-actions">
      <button type="button" class="cancel" :disabled="saving" @click="emit('cancel')">Cancel</button>
      <button type="submit" class="save" :disabled="saving">{{ saving ? 'Saving…' : submitLabel }}</button>
    </div>
  </form>
</template>

<style scoped>
.encounter-form { --encounter-accent: var(--red); display: grid; gap: 16px; min-width: 0; font-family: var(--font-body); }
.encounter-form.environment { --encounter-accent: var(--blue); }
fieldset { min-width: 0; border: 0; border-top: 2px solid var(--encounter-accent); padding: 10px 0 0; }
legend { padding-right: 10px; color: var(--text-primary); font: 600 17px var(--font-display); }
.identity-grid, .detail-grid, .stat-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.identity-grid { margin-bottom: 12px; }
.wide { grid-column: 1 / -1; }
.text-grid { display: grid; gap: 12px; }
label { display: flex; flex-direction: column; gap: 5px; min-width: 0; color: var(--text-secondary); font-size: 12px; }
input, select, textarea { width: 100%; min-width: 0; padding: 8px; color: var(--text-primary); background: var(--bg-tertiary); font-size: 13px; }
select { text-transform: capitalize; }
textarea { resize: vertical; line-height: 1.5; }
.features { min-height: 240px; }
.hint { font-size: 11px; line-height: 1.5; }
.attack-cost { color: var(--encounter-accent); font-weight: 600; }
.attack-cost input { border-color: var(--encounter-accent); font-variant-numeric: tabular-nums; }
.form-error { padding: 12px; border: 1px solid var(--red); border-radius: var(--radius-md); background: var(--red-bg); color: var(--text-primary); font-size: 12px; }
.form-error ul { padding-left: 18px; margin-top: 6px; }
.field-error { color: var(--text-primary); font-size: 11px; }
[aria-invalid="true"] { border-color: var(--red); }
.form-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; border-top: 1px solid var(--border); padding-top: 12px; }
button { padding: 8px 14px; font-size: 13px; }
.cancel { background: var(--bg-secondary); color: var(--text-secondary); }
.save { color: var(--accent); border-color: var(--accent-border); background: var(--accent-bg); }
input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
fieldset:disabled, button:disabled { opacity: .6; }
@media (min-width: 700px) { .stat-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 360px) { .detail-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
