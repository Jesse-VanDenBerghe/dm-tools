<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import type { Combatant } from '~/server/utils/db'
import type { TokenImage } from '~/server/utils/tableTokens'
import type { DeathMoveType } from '~/types/daggerheart'
import { ArrowRight, Ellipsis, Minus, Plus } from '@lucide/vue'
import { tokenInitials } from '~/utils/tokenInitials'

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
    class="combatant-card ui-art-row"
    :data-combatant-id="combatant.id"
    :class="{ selected, targetable, targeting, down, dragging, active: selected || targeting || targetable }"
    :draggable="!down"
    @pointerdown.capture="controlOrigin = isDragControl($event.target)"
    @pointerup.capture="controlOrigin = false"
    @dragstart="dragStart"
    @dragend="dragEnd"
    @dragover="emit('drag-over', $event)"
    @drop="emit('drop', $event)"
  >
    <ArtStrip :image="image" :entity-type="combatant.isPlayer ? 'pc' : 'adversary'" :initials="tokenInitials(label)" />
    <div class="ui-art-text card-body">
      <header class="card-header">
        <button
          type="button"
          class="combatant-select ui-art-name"
          :aria-pressed="!!selected"
          :aria-label="targetable ? `Choose ${label} as target` : `Select ${label}`"
          @click="emit('select')"
        >{{ label }}</button>
        <span v-if="down" class="down-label ui-chip">Down</span>
        <div ref="menuRef" class="card-menu" @keydown.esc="menuOpen = false">
          <button type="button" class="menu-btn icon-btn" :aria-label="`Manage ${label}`" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen"><Ellipsis :size="16" /></button>
          <div v-if="menuOpen" class="menu-dropdown">
            <button v-for="condition in ['Hidden', 'Restrained', 'Vulnerable']" :key="condition" type="button" class="ui-text-btn" :aria-pressed="conditions.includes(condition)" @click="toggleCondition(condition)">
              {{ conditions.includes(condition) ? 'Remove' : 'Add' }} {{ condition }}
            </button>
            <form class="custom-condition" @submit.prevent="addCondition">
              <input v-model="customCondition" class="ui-underline-input" aria-label="Other condition" placeholder="Other condition" />
              <button type="submit" class="ui-text-btn accent-btn" aria-label="Add condition">Add</button>
            </form>
            <button v-if="!combatant.isPlayer && combatant.armorSlots > 0" type="button" class="ui-text-btn" @click="emit('update', combatant.id, { armorSlotsUsed: 0 }); menuOpen = false">Reset armor</button>
            <button v-if="!combatant.isPlayer" type="button" class="remove-btn ui-text-btn danger" @click="emit('remove', combatant.id); menuOpen = false">Remove adversary</button>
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
        <button v-for="condition in conditions" :key="condition" type="button" class="ui-chip" :aria-label="`Remove ${condition} condition`" @click="toggleCondition(condition)">{{ condition }} ×</button>
      </div>
      <div class="resource-pair">
        <div class="resource-row health-row">
          <div class="resource-heading"><span class="ui-label">Health</span><strong>{{ combatant.currentHp }} / {{ combatant.maxHp }}</strong></div>
          <button type="button" class="icon-btn" aria-label="Decrease health" @click="adjust('currentHp', -1)"><Minus :size="13" /></button>
          <button type="button" class="icon-btn" aria-label="Increase health" @click="adjust('currentHp', 1)"><Plus :size="13" /></button>
        </div>
        <div v-if="!combatant.isPlayer" class="resource-row stress-row">
          <div class="resource-heading"><span class="ui-label">Stress</span><strong>{{ combatant.currentStress }} / {{ combatant.maxStress }}</strong></div>
          <button type="button" class="icon-btn" aria-label="Decrease stress" @click="adjust('currentStress', -1)"><Minus :size="13" /></button>
          <button type="button" class="icon-btn" aria-label="Increase stress" @click="adjust('currentStress', 1)"><Plus :size="13" /></button>
        </div>
        <small class="thresholds ui-art-aside">Major {{ combatant.thresholdMajor }} / Severe {{ combatant.thresholdSevere }}</small>
      </div>
      <div v-if="!combatant.isPlayer && combatant.armorSlots > 0" class="resource-pair secondary-resources">
        <div class="armor-row">
          <div class="resource-heading"><span class="ui-label">Armor</span><small :aria-label="`${combatant.armorSlotsUsed} of ${combatant.armorSlots} armor slots used`">{{ combatant.armorSlotsUsed }} / {{ combatant.armorSlots }}</small></div>
          <div class="armor-slots">
            <button
              v-for="slot in combatant.armorSlots" :key="slot" type="button" class="icon-btn"
              :aria-label="`${slot <= combatant.armorSlotsUsed ? 'Clear' : 'Mark'} armor slot ${slot}`"
              :aria-pressed="slot <= combatant.armorSlotsUsed"
              @click="emit('update', combatant.id, { armorSlotsUsed: slot <= combatant.armorSlotsUsed ? slot - 1 : slot })"
            >{{ slot <= combatant.armorSlotsUsed ? '◆' : '◇' }}</button>
          </div>
        </div>
      </div>
      <div class="card-actions">
        <button type="button" class="damage-btn ui-text-btn accent-btn" @click="emit('damage', combatant.id)">Damage</button>
        <button type="button" class="act-against-btn ui-btn-outline" :disabled="down" @click="emit('act-against')">Act against <ArrowRight :size="14" /></button>
      </div>
      <form v-if="down && combatant.isPlayer" class="death-flow detail-panel" @submit.prevent="recordDeath">
        <h4 class="ui-label ui-label-accent">Death move</h4>
        <label class="ui-field"><span class="ui-label">Choose move</span>
          <select v-model="deathMove" class="ui-underline-input" aria-label="Death move">
            <option value="blaze_of_glory">Blaze of Glory</option>
            <option value="avoid_death">Avoid Death</option>
            <option value="risk_it_all">Risk It All</option>
          </select>
        </label>
        <label class="ui-field"><span class="ui-label">{{ deathMove === 'risk_it_all' ? 'Rolled outcome (required)' : 'Outcome note' }}</span>
          <input v-model="deathOutcome" class="ui-underline-input" aria-label="Death outcome" :required="deathMove === 'risk_it_all'" />
        </label>
        <label class="ui-field"><span class="ui-label">Scar or consequence</span> <input v-model="deathScar" class="ui-underline-input" aria-label="Scar or consequence" /></label>
        <label class="checkbox-label"><input v-model="deathRetired" aria-label="Retired" type="checkbox" /> Retired</label>
        <button type="submit" class="ui-btn-outline" :disabled="deathMove === 'risk_it_all' && !deathOutcome.trim()">Record death move</button>
      </form>
    </div>
  </article>
</template>

<style scoped>
/* open art row: the token fades in on the left, text sits over its tail; no box around the combatant */
.combatant-card { --art-row-h: 112px; container-type: inline-size; min-width: 0; min-height: 0; justify-content: flex-start; overflow: visible; font-size: 13px; line-height: 1.45; }
.combatant-card .ui-art-strip { width: 124px; }
.combatant-card .card-body { margin-left: 120px; padding: 10px 4px 10px 0; gap: 5px; }
/* selected / acting use the shared .ui-art-row.active; a valid target swaps the copper for blue */
.combatant-card.targetable { background: linear-gradient(90deg, var(--blue-bg), transparent 85%); }
.combatant-card.targetable::before { background: var(--blue); }
.combatant-card.targetable .ui-art-name { color: var(--blue); }
.combatant-card.down .ui-art-strip { filter: grayscale(1); opacity: .5; }
.combatant-card.down .combatant-select { color: var(--text-secondary); }
.combatant-card[draggable="true"] { cursor: grab; }
.combatant-card.dragging { cursor: grabbing; opacity: .6; }
.combatant-card :is(input, textarea) { cursor: text; }
.combatant-card :is(select, a, summary) { cursor: pointer; }
.combatant-card button:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }

.card-header { display: flex; align-items: center; gap: 8px; min-width: 0; }
.combatant-card .combatant-select {
  flex: 1; min-width: 0; padding: 0; border: none; background: none; font-size: 18px; line-height: 1.25;
  text-align: left; white-space: normal; overflow-wrap: anywhere; cursor: pointer; transition: color var(--transition-fast);
}
.combatant-card .combatant-select:hover { color: var(--accent); }
.down-label { color: var(--red); border-color: var(--red); }
.card-menu { position: relative; flex-shrink: 0; }

/* fixed-size icon controls: no box, the global button padding reset so the icon keeps its size */
.icon-btn {
  display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0;
  border: none; border-radius: 50%; background: none; color: var(--text-secondary); transition: color var(--transition-fast), background var(--transition-fast);
}
.icon-btn:hover:not(:disabled) { color: var(--accent); background: var(--accent-bg); }
.accent-btn, .accent-btn:hover { color: var(--accent); }

/* popover: the one surface here, it floats over the roster */
.menu-dropdown {
  position: absolute; top: 30px; right: 0; z-index: 10; display: grid; justify-items: start; gap: 10px;
  width: 220px; padding: 12px 14px; border: 1px solid var(--accent-line); border-radius: var(--radius-md);
  background: var(--bg-secondary); box-shadow: var(--shadow-md);
}
.menu-dropdown > .ui-text-btn { color: var(--text-secondary); }
.menu-dropdown > .ui-text-btn:hover { color: var(--text-primary); }
.menu-dropdown > .ui-text-btn[aria-pressed="true"] { color: var(--accent); }
.custom-condition { display: flex; align-items: center; gap: 10px; width: 100%; }
.custom-condition input { min-width: 0; }

.health-bar {
  width: 100%; height: 4px; margin: 2px 0; overflow: hidden; border-radius: 2px;
  background: var(--border); color: var(--green);
}
.health-bar.wounded { color: var(--accent); }
.health-bar.critical { color: var(--red); }
.health-bar-fill { height: 100%; background: currentColor; transition: width var(--transition-base); }

.target-hint { margin: 0; color: var(--blue); font-size: 12px; }
.condition-tags { display: flex; flex-wrap: wrap; gap: 5px; }
.condition-tags .ui-chip { background: none; cursor: pointer; color: var(--purple); border-color: var(--purple-bg); }
.condition-tags .ui-chip:hover { border-color: var(--purple); }

.resource-pair { display: flex; flex-wrap: wrap; gap: 4px 18px; }
.resource-row { display: flex; align-items: center; gap: 2px; }
.resource-heading { display: flex; align-items: baseline; gap: 6px; margin-right: 4px; }
.resource-heading strong, .resource-heading small { font-variant-numeric: tabular-nums; font-weight: 500; }
.resource-heading small { font-size: 12px; color: var(--text-secondary); }
.stress-row .ui-label { color: var(--purple); }
.armor-row { display: flex; align-items: center; gap: 6px; }
.armor-slots { display: flex; flex-wrap: wrap; gap: 0; }
.armor-slots .icon-btn { width: 20px; color: var(--text-muted); }
.armor-slots .icon-btn[aria-pressed="true"] { color: var(--accent); }

.resource-pair { align-items: center; }
.thresholds { margin-left: auto; font-variant-numeric: tabular-nums; }
.card-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 4px 16px; }
.act-against-btn { padding: 3px 12px; font-size: 12px; }

.detail-panel { display: grid; gap: 10px; margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--accent-line); justify-items: start; }
.detail-panel h4 { margin: 0; font-weight: 400; }
.detail-panel .ui-field { width: 100%; }
.detail-panel .checkbox-label { display: flex; align-items: center; gap: 7px; font-size: 13px; color: var(--text-secondary); }
.checkbox-label input { width: 16px; height: 16px; padding: 0; accent-color: var(--accent); }
@container (max-width: 300px) {
  .combatant-card .card-body { margin-left: 64px; }
}
</style>
