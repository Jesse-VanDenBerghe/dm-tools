<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import type { Combatant } from '~/server/utils/db'
import type { TokenImage } from '~/server/utils/tableTokens'
import type { DeathMoveType } from '~/types/daggerheart'

const props = defineProps<{
  combatant: Combatant
  label: string
  image?: TokenImage | null
  selected?: boolean
  targetable?: boolean
  targeting?: boolean
}>()
const emit = defineEmits<{
  'select': []
  'act-against': []
  'drag-start': [event: DragEvent]
  'drag-end': []
  'drag-over': [event: DragEvent]
  'drop': [event: DragEvent]
  'update': [id: number, updates: Partial<Pick<Combatant, 'currentHp' | 'currentStress' | 'armorSlotsUsed' | 'conditions' | 'currentHope'>>]
  'remove': [id: number]
  'damage': [id: number]
  'death-move': [id: number, move: DeathMoveType, outcome: string, scar: string, retired: boolean]
}>()

const down = computed(() => props.combatant.currentHp <= 0)
const healthMax = computed(() => nonnegative(props.combatant.maxHp))
const healthCurrent = computed(() => Math.min(healthMax.value, nonnegative(props.combatant.currentHp)))
const healthPercent = computed(() => healthMax.value > 0 ? healthCurrent.value / healthMax.value * 100 : 0)
const healthTone = computed(() => healthPercent.value < 25 ? 'critical' : healthPercent.value < 50 ? 'wounded' : 'healthy')
const menuOpen = ref(false)
const menuRef = ref<HTMLElement | null>(null)
const customCondition = ref('')
const conditions = computed(() => props.combatant.conditions.split(',').map(value => value.trim()).filter(Boolean))
const deathMove = ref<DeathMoveType>('avoid_death')
const deathOutcome = ref('')
const deathScar = ref('')
const deathRetired = ref(false)

function nonnegative(value: number): number {
  return Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0
}
function adjust(field: 'currentHp' | 'currentStress', delta: number) {
  const c = props.combatant
  if (c.isPlayer && field === 'currentStress') return
  const max = field === 'currentHp' ? c.maxHp : c.maxStress
  emit('update', c.id, { [field]: Math.max(0, Math.min(max, c[field] + delta)) })
}
function toggleCondition(condition: string) {
  const next = conditions.value.includes(condition)
    ? conditions.value.filter(value => value !== condition)
    : [...conditions.value, condition]
  emit('update', props.combatant.id, { conditions: next.join(',') })
  menuOpen.value = false
}
function addCondition() {
  const condition = customCondition.value.trim()
  if (!condition) return
  if (!conditions.value.includes(condition)) toggleCondition(condition)
  customCondition.value = ''
}
function outsideMenu(event: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(event.target as Node)) menuOpen.value = false
}
watch(menuOpen, open => {
  if (open) document.addEventListener('click', outsideMenu)
  else document.removeEventListener('click', outsideMenu)
})
onUnmounted(() => document.removeEventListener('click', outsideMenu))
function recordDeath() {
  if (deathMove.value === 'risk_it_all' && !deathOutcome.value.trim()) return
  emit('death-move', props.combatant.id, deathMove.value, deathOutcome.value.trim(), deathScar.value.trim(), deathRetired.value)
  deathOutcome.value = ''
  deathScar.value = ''
  deathRetired.value = false
}
const dragging = ref(false)
let controlOrigin = false
function isDragControl(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('button:not(.combatant-select), input, select, textarea, a, summary')
}
function dragStart(event: DragEvent) {
  // Native dragging can target the draggable ancestor rather than the pressed control.
  if (down.value || controlOrigin || isDragControl(event.target)) {
    event.preventDefault()
    return
  }
  dragging.value = true
  emit('drag-start', event)
}
function dragEnd() {
  controlOrigin = false
  if (!dragging.value) return
  dragging.value = false
  emit('drag-end')
}
</script>

<template>
  <article
    class="combatant-card"
    :data-combatant-id="combatant.id"
    :class="{ selected, targetable, targeting, down, dragging }"
    :draggable="!down"
    @pointerdown.capture="controlOrigin = isDragControl($event.target)"
    @pointerup.capture="controlOrigin = false"
    @dragstart="dragStart"
    @dragend="dragEnd"
    @dragover="emit('drag-over', $event)"
    @drop="emit('drop', $event)"
  >
    <header class="card-header">
      <TokenAvatar v-if="image" :image="image" :size="28" :side="combatant.isPlayer ? 'pc' : 'adversary'" />
      <button
        type="button"
        class="combatant-select"
        :aria-pressed="!!selected"
        :aria-label="targetable ? `Choose ${label} as target` : `Select ${label}`"
        @click="emit('select')"
      >{{ label }}</button>
      <span v-if="down" class="down-label">Down</span>
      <div ref="menuRef" class="card-menu" @keydown.esc="menuOpen = false">
        <button type="button" class="menu-btn" :aria-label="`Manage ${label}`" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">•••</button>
        <div v-if="menuOpen" class="menu-dropdown">
          <button v-for="condition in ['Hidden', 'Restrained', 'Vulnerable']" :key="condition" type="button" :aria-pressed="conditions.includes(condition)" @click="toggleCondition(condition)">
            {{ conditions.includes(condition) ? 'Remove' : 'Add' }} {{ condition }}
          </button>
          <form class="custom-condition" @submit.prevent="addCondition">
            <input v-model="customCondition" aria-label="Other condition" placeholder="Other condition" />
            <button type="submit" aria-label="Add condition">Add</button>
          </form>
          <button v-if="!combatant.isPlayer && combatant.armorSlots > 0" type="button" @click="emit('update', combatant.id, { armorSlotsUsed: 0 }); menuOpen = false">Reset armor</button>
          <button v-if="!combatant.isPlayer" type="button" class="remove-btn" @click="emit('remove', combatant.id); menuOpen = false">Remove adversary</button>
        </div>
      </div>
    </header>
    <div
      class="health-bar"
      :class="healthTone"
      role="progressbar"
      :aria-label="`${label} health`"
      :aria-valuemin="0"
      :aria-valuemax="healthMax || 1"
      :aria-valuenow="healthCurrent"
      :aria-valuetext="`${healthCurrent} of ${healthMax} HP`"
    >
      <div class="health-bar-fill" :style="{ width: `${healthPercent}%` }" />
    </div>
    <p v-if="targeting && !targetable" class="target-hint">Acting — choose an opponent</p>
    <div v-if="conditions.length" class="condition-tags">
      <button v-for="condition in conditions" :key="condition" type="button" :aria-label="`Remove ${condition} condition`" @click="toggleCondition(condition)">{{ condition }} ×</button>
    </div>
    <div class="resource-pair">
      <div class="resource-row health-row">
        <div class="resource-heading"><span>Health</span><strong>{{ combatant.currentHp }} / {{ combatant.maxHp }}</strong></div>
        <button type="button" aria-label="Decrease health" @click="adjust('currentHp', -1)">−</button>
        <button type="button" aria-label="Increase health" @click="adjust('currentHp', 1)">+</button>
      </div>
      <div v-if="!combatant.isPlayer" class="resource-row stress-row">
        <div class="resource-heading"><span>Stress</span><strong>{{ combatant.currentStress }} / {{ combatant.maxStress }}</strong></div>
        <button type="button" aria-label="Decrease stress" @click="adjust('currentStress', -1)">−</button>
        <button type="button" aria-label="Increase stress" @click="adjust('currentStress', 1)">+</button>
      </div>
    </div>
    <div v-if="!combatant.isPlayer && combatant.armorSlots > 0" class="resource-pair secondary-resources">
      <div class="armor-row">
        <div class="resource-heading"><span>Armor</span><small :aria-label="`${combatant.armorSlotsUsed} of ${combatant.armorSlots} armor slots used`">{{ combatant.armorSlotsUsed }} / {{ combatant.armorSlots }}</small></div>
        <div class="armor-slots">
          <button
            v-for="slot in combatant.armorSlots" :key="slot" type="button"
            :aria-label="`${slot <= combatant.armorSlotsUsed ? 'Clear' : 'Mark'} armor slot ${slot}`"
            :aria-pressed="slot <= combatant.armorSlotsUsed"
            @click="emit('update', combatant.id, { armorSlotsUsed: slot <= combatant.armorSlotsUsed ? slot - 1 : slot })"
          >{{ slot <= combatant.armorSlotsUsed ? '◆' : '◇' }}</button>
        </div>
      </div>
    </div>
    <div class="card-actions">
      <small>Major {{ combatant.thresholdMajor }} / Severe {{ combatant.thresholdSevere }}</small>
      <button type="button" class="damage-btn" @click="emit('damage', combatant.id)">Damage</button>
      <button type="button" class="act-against-btn" :disabled="down" @click="emit('act-against')">Act against...</button>
    </div>
    <form v-if="down && combatant.isPlayer" class="death-flow detail-panel" @submit.prevent="recordDeath">
      <h4>Death move</h4>
      <label>Choose move
        <select v-model="deathMove" aria-label="Death move">
          <option value="blaze_of_glory">Blaze of Glory</option>
          <option value="avoid_death">Avoid Death</option>
          <option value="risk_it_all">Risk It All</option>
        </select>
      </label>
      <label>{{ deathMove === 'risk_it_all' ? 'Rolled outcome (required)' : 'Outcome note' }}
        <input v-model="deathOutcome" aria-label="Death outcome" :required="deathMove === 'risk_it_all'" />
      </label>
      <label>Scar or consequence <input v-model="deathScar" aria-label="Scar or consequence" /></label>
      <label class="checkbox-label"><input v-model="deathRetired" aria-label="Retired" type="checkbox" /> Retired</label>
      <button type="submit" :disabled="deathMove === 'risk_it_all' && !deathOutcome.trim()">Record death move</button>
    </form>
  </article>
</template>

<style scoped>
.combatant-card {
  container-type: inline-size;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid #33414d;
  border-radius: 8px;
  background: #111c28;
  color: #f0e8d8;
  font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.combatant-card.selected { border-color: #d0985c; box-shadow: inset 3px 0 #d0985c; }
.combatant-card.targetable { border-color: #5a9aaa; outline: 2px solid #5a9aaa; outline-offset: 2px; }
.combatant-card.targeting { border-color: #d0985c; outline: 2px solid #d0985c; outline-offset: 2px; }
.combatant-card.down { border-style: dashed; }
.combatant-card[draggable="true"] { cursor: grab; }
.combatant-card.dragging { cursor: grabbing; }
.combatant-card :is(input, textarea) { cursor: text; }
.combatant-card :is(select, a, summary) { cursor: pointer; }
.combatant-card button, .combatant-card input, .combatant-card select {
  box-sizing: border-box;
  min-height: 32px;
  border: 1px solid #43505c;
  border-radius: 4px;
  background: #0b1118;
  color: #f0e8d8;
  font: inherit;
}
.combatant-card button { padding: 4px 9px; cursor: pointer; }
.combatant-card button:hover:not(:disabled) { border-color: #d0985c; background: #1b2a37; }
.combatant-card button:disabled { opacity: .5; cursor: not-allowed; }
.combatant-card :is(button, input, select):focus-visible { outline: 2px solid #5a9aaa; outline-offset: 3px; }
.card-header { display: flex; align-items: flex-start; gap: 8px; }
.health-bar {
  box-sizing: border-box;
  width: 100%;
  height: 10px;
  margin: 6px 0 2px;
  overflow: hidden;
  border: 1px solid currentColor;
  border-radius: 3px;
  background: #0b1118;
  color: var(--green, #508a70);
}
.health-bar.wounded { color: #d0985c; }
.health-bar.critical { color: var(--red, #c85060); }
.health-bar-fill { height: 100%; background: currentColor; }
.combatant-card .combatant-select {
  flex: 1;
  min-width: 0;
  padding: 3px 0;
  border: 0;
  background: none;
  font-size: 15px;
  font-weight: 650;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
}
.down-label { padding-top: 6px; color: #d0985c; }
.card-menu { position: relative; }
.menu-dropdown {
  position: absolute;
  top: 36px;
  right: 0;
  z-index: 10;
  display: grid;
  gap: 6px;
  width: 240px;
  max-width: 75vw;
  padding: 10px;
  border: 1px solid #5a9aaa;
  border-radius: 6px;
  background: #0b1118;
  box-shadow: 0 8px 24px #0008;
}
.menu-dropdown > button { text-align: left; }
.custom-condition { display: flex; gap: 5px; }
.custom-condition input { width: 100%; min-width: 0; }
.combatant-card .remove-btn { color: #e9a297; }
.target-hint { margin: 4px 0 8px; color: #86bac6; font-size: 12px; }
.condition-tags { display: flex; flex-wrap: wrap; gap: 5px; margin: 6px 0; }
.condition-tags button { color: #d9ccea; }
.resource-pair { display: flex; flex-wrap: wrap; gap: 8px 14px; margin-top: 5px; }
.resource-pair > div { flex: 1 1 100px; min-width: 0; }
.resource-row { display: grid; grid-template-columns: 1fr 28px 28px; align-items: center; gap: 3px 4px; }
.resource-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 2px 6px; grid-column: 1 / -1; }
.resource-row > button:first-of-type { grid-column: 2; }
.combatant-card :is(.resource-row, .armor-slots) > button { min-height: 28px; min-width: 28px; padding: 2px 4px; }
.resource-row strong { font-variant-numeric: tabular-nums; }
.health-row .resource-heading > span { color: #a9c5ad; }
.stress-row .resource-heading > span { color: #9080b8; }
.armor-row { display: flex; flex-direction: column; gap: 3px; }
.armor-slots { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 4px; }
.armor-slots button[aria-pressed="true"] { color: #d0985c; border-color: #d0985c; }
.card-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; margin-top: 5px; padding-top: 4px; border-top: 1px solid #33414d; }
.combatant-card .card-actions > button { min-height: 28px; padding: 2px 9px; }
.card-actions small { flex: 1 1 100%; }
.combatant-card .act-against-btn { margin-left: auto; color: #d0985c; }
small { font-size: 12px; color: #c2bcb0; }
.detail-panel { display: grid; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid #43505c; }
.detail-panel h4 { margin: 0; font: 600 16px Palatino, "Palatino Linotype", serif; }
.detail-panel label { display: grid; gap: 4px; }
.detail-panel :is(input:not([type="checkbox"]), select) { width: 100%; min-width: 0; padding: 5px 7px; }
.detail-panel .checkbox-label { display: flex; align-items: center; gap: 7px; }
.checkbox-label input { min-height: 18px; width: 18px; accent-color: #d0985c; }
@container (min-width: 390px) {
  .resource-heading { grid-column: 1; }
}
</style>
