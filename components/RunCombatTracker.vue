<script setup lang="ts">
import { Plus, Swords, ArrowRight, X } from '@lucide/vue'
import type { Combatant, CombatState } from '~/server/utils/db'
import type { TokenImage } from '~/server/utils/tableTokens'
import { combatantLabel } from '~/utils/combatLabel'
import { canTarget as canTargetPair } from '~/utils/combatTarget'
import type { AdversaryInput, DeathMoveType, SessionReference } from '~/types/daggerheart'
import type { CombatProfile } from '~/types/combat'
import { revealOwner } from '~/utils/revealOwner'
import type { EncounterAction } from '~/types/encounterActions'

const props = defineProps<{
  state: CombatState | null
  combatants: Combatant[]
  preparedAdversaries?: SessionReference[]
  profiles?: CombatProfile[]
  tokenImages?: Record<number, TokenImage>
}>()
const emit = defineEmits<{
  'start-combat': []
  'end-combat': []
  'add-combatant': [input: AdversaryInput & { currentHp: number; currentStress: number; armorSlotsUsed: number; isPlayer: boolean }]
  'add-pc': []
  'open-pc': [slug: string]
  'update-combatant': [id: number, updates: Partial<Pick<Combatant, 'currentHp' | 'currentStress' | 'armorSlotsUsed' | 'conditions' | 'currentHope'>>]
  'remove-combatant': [id: number]
  'add-prepared': [reference: SessionReference]
  'damage': [combatantId: number]
  'death-move': [combatantId: number, move: DeathMoveType, outcome: string, scar: string, retired: boolean]
  attack: [pair: { attackerId: number; targetId: number }]
  'use-action': [combatantId: number, action: EncounterAction]
}>()
// Shared with the combat map (v-model in run.vue); works standalone when not bound.
const selectedId = defineModel<number | null>('selectedId', { default: null })
const targetingId = ref<number | null>(null)
const draggingId = ref<number | null>(null)
const showAddForm = ref(false)
const groups = computed(() => [
  { name: 'Party', isPlayer: true, combatants: props.combatants.filter(c => c.isPlayer) },
  { name: 'Adversaries', isPlayer: false, combatants: props.combatants.filter(c => !c.isPlayer) },
])
const selected = computed(() => props.combatants.find(c => c.id === selectedId.value)
  ?? props.combatants.find(c => !c.isPlayer) ?? props.combatants[0])
const profile = computed(() => props.profiles?.find(p => p.combatantId === selected.value?.id))
const targeting = computed(() => props.combatants.find(c => c.id === (draggingId.value ?? targetingId.value)))

function label(c: Combatant): string {
  return combatantLabel(c, props.combatants)
}
function canTarget(c: Combatant): boolean {
  return canTargetPair(targeting.value, c)
}
function select(c: Combatant) {
  if (targetingId.value !== null && canTarget(c)) {
    emit('attack', { attackerId: targetingId.value, targetId: c.id })
    targetingId.value = null
  } else selectedId.value = c.id
}
function beginTargeting(c: Combatant) {
  selectedId.value = c.id
  targetingId.value = c.id
}
function startDrag(c: Combatant, event: DragEvent) {
  if (c.currentHp <= 0) { event.preventDefault(); return }
  draggingId.value = c.id
  selectedId.value = c.id
  targetingId.value = null
  if (event.dataTransfer) {
    event.dataTransfer.setData('application/x-dm-combatant', String(c.id))
    event.dataTransfer.effectAllowed = 'link'
  }
}
function dragOver(c: Combatant, event: DragEvent) {
  if (!canTarget(c) || draggingId.value === null) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'link'
}
function drop(c: Combatant, event: DragEvent) {
  if (!canTarget(c) || draggingId.value === null) return
  event.preventDefault()
  emit('attack', { attackerId: draggingId.value, targetId: c.id })
  draggingId.value = null
}
function submitAdd(input: AdversaryInput) {
  emit('add-combatant', { ...input, currentHp: input.maxHp, currentStress: 0, armorSlotsUsed: 0, isPlayer: false })
  showAddForm.value = false
}
watch(() => props.state?.active, () => {
  targetingId.value = null
  draggingId.value = null
})
watch(() => targeting.value?.currentHp, hp => {
  if (hp === undefined || hp <= 0) { targetingId.value = null; draggingId.value = null }
})
</script>

<template>
  <div class="combat-tracker">
    <div v-if="!state?.active" class="combat-start">
      <Swords :size="24" />
      <h2>Ready for the next encounter</h2>
      <p>Start a scene encounter, or begin combat and add adversaries here.</p>
      <button class="primary-action" @click="emit('start-combat')">Start combat</button>
      <button v-if="!combatants.some(c => c.isPlayer)" @click="emit('add-pc')">Add a player character</button>
    </div>
    <template v-else>
      <header class="combat-header">
        <div><Swords :size="18" /><h2>Combat</h2><span class="active-mark">Active</span></div>
        <button class="end-btn" @click="emit('end-combat')">End combat</button>
      </header>
      <div v-if="targetingId !== null && targeting" class="target-instruction" role="status">
        <strong>{{ label(targeting) }}</strong><ArrowRight :size="16" />
        <span>Choose {{ targeting.isPlayer ? 'an adversary' : 'a player' }} to target.</span>
        <button aria-label="Cancel targeting" @click="targetingId = null"><X :size="16" /></button>
      </div>
      <div class="combat-workbench">
        <section v-for="group in groups" :key="group.name" class="roster-column" :class="{ adversaries: !group.isPlayer }">
          <header class="column-header"><h3>{{ group.name }}</h3><span>{{ group.combatants.length }}</span></header>
          <div class="combatant-list">
            <CombatantCard
              v-for="c in group.combatants" :key="c.id" :combatant="c" :label="label(c)"
              :image="tokenImages?.[c.id] ?? null" :selected="selected?.id === c.id" :targetable="canTarget(c)" :targeting="targetingId === c.id"
              @select="select(c)" @act-against="beginTargeting(c)"
              @drag-start="startDrag(c, $event)" @drag-end="draggingId = null"
              @drag-over="dragOver(c, $event)" @drop="drop(c, $event)"
              @update="(id, updates) => emit('update-combatant', id, updates)"
              @remove="id => emit('remove-combatant', id)"
              @damage="id => emit('damage', id)"
              @death-move="(id, move, outcome, scar, retired) => emit('death-move', id, move, outcome, scar, retired)"
            />
            <p v-if="!group.combatants.length" class="empty-roster">{{ group.isPlayer ? 'No player characters yet.' : 'No adversaries in this combat.' }}</p>
          </div>
          <button v-if="group.isPlayer" class="add-btn" @click="emit('add-pc')"><Plus :size="14" /> Add player character</button>
          <template v-else>
            <details v-if="preparedAdversaries?.length" class="reinforcements">
              <summary>Add from prepared <span>{{ preparedAdversaries.length }}</span></summary>
              <button v-for="reference in preparedAdversaries" :key="reference.id" @click="emit('add-prepared', reference)">
                <span>{{ reference.label }}<small>{{ reference.maxHp }} HP · {{ reference.thresholdMajor }}/{{ reference.thresholdSevere }}</small></span>
                <span class="add-copy"><Plus :size="14" /> Add copy</span>
              </button>
            </details>
            <AdversaryForm v-if="showAddForm" submit-label="Add to combat" @submit="submitAdd" @cancel="showAddForm = false" />
            <button v-else class="add-btn" @click="showAddForm = true"><Plus :size="14" /> Create quick adversary</button>
          </template>
        </section>
        <aside :key="selected?.id ?? 'empty'" class="reference-column">
          <header class="column-header"><h3>Reference</h3></header>
          <template v-if="selected">
            <div class="reference-heading">
              <span class="reference-kind">{{ selected.isPlayer ? 'Player character' : 'Adversary' }}</span>
              <h2>{{ label(selected) }}</h2>
              <RevealToggle :owner="revealOwner(selected)" :name="label(selected)" :art-url="tokenImages?.[selected.id]?.url" />
              <button class="primary-action" :disabled="selected.currentHp <= 0" @click="beginTargeting(selected)">Act against... <ArrowRight :size="15" /></button>
              <button v-if="selected.pcSlug" class="character-link" @click="emit('open-pc', selected.pcSlug)">Open character sheet</button>
            </div>
            <EncounterStatBlock v-if="!selected.isPlayer && profile?.statBlock" entity-type="adversary" :data="profile.statBlock" :show-actions="false" compact />
            <dl v-else class="reference-stats">
              <div><dt>{{ selected.isPlayer ? 'Evasion' : 'Difficulty' }}</dt><dd>{{ selected.evasion }}</dd></div>
              <div><dt>Major / Severe</dt><dd>{{ selected.thresholdMajor }} / {{ selected.thresholdSevere }}</dd></div>
            </dl>
            <CombatActionList
              v-if="!selected.isPlayer && profile?.statBlock"
              :data="profile.statBlock" :fear="state.fear" :disabled="selected.currentHp <= 0"
              @use="action => emit('use-action', selected!.id, action)"
            />
            <WikilinkBody v-if="profile?.features" :text="profile.features" />
            <p v-else class="reference-empty">No additional features recorded.</p>
          </template>
          <p v-else class="reference-empty">Select a combatant to read its attacks and features.</p>
        </aside>
      </div>
    </template>
  </div>
</template>

<style scoped>
.combat-tracker { display: flex; flex-direction: column; gap: 14px; height: 100%; }
.combat-header, .combat-header > div, .column-header { display: flex; align-items: center; gap: 10px; }
.combat-header { justify-content: space-between; padding-bottom: 12px; border-bottom: 1px solid var(--accent-border); }
.combat-header h2, .reference-heading h2 { font-family: var(--font-display); font-weight: 400; font-size: 25px; line-height: 1.2; }
.combat-header svg { color: var(--accent); }
.active-mark { font-size: 11px; color: var(--green); }
.end-btn { color: var(--red); border: none; background: none; font-size: 12px; }
.combat-workbench { display: grid; grid-template-columns: minmax(240px, .9fr) minmax(260px, 1fr) minmax(280px, 1fr); gap: 20px; align-items: stretch; flex: 1; min-height: 0; }
.roster-column, .reference-column { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; }
.roster-column { padding-right: 4px; }
.column-header { justify-content: space-between; margin-bottom: 12px; }
.column-header h3 { font-size: 12px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase; color: var(--blue); }
.adversaries .column-header h3 { color: var(--red); }
.reference-column .column-header h3 { color: var(--accent); }
.column-header > span { font-size: 12px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.combatant-list { display: flex; flex-direction: column; gap: 10px; }
.reference-column { padding-left: 20px; border-left: 1px solid var(--border); }
.reference-column :deep(.encounter-stat-block > header h3), .reference-column :deep(.encounter-stat-block > header .kind) { display: none; }
.reference-column :deep(.wikilink-body) { margin-top: 18px; font-size: 14px; line-height: 1.65; }
.reference-heading { display: flex; flex-direction: column; align-items: start; gap: 10px; margin-bottom: 20px; }
.reference-kind { font-size: 11px; color: var(--text-secondary); }
.primary-action { display: inline-flex; align-items: center; gap: 8px; color: var(--accent); border-color: var(--accent-border); background: var(--accent-bg); }
.character-link, .add-btn { color: var(--text-secondary); background: none; border: none; font-size: 12px; }
.add-btn { display: flex; align-items: center; gap: 6px; margin-top: 12px; padding-left: 0; }
.reference-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
.reference-stats dt { color: var(--text-secondary); font-size: 11px; }
.reference-stats dd { font-size: 20px; font-variant-numeric: tabular-nums; }
.reference-empty, .empty-roster { font-size: 13px; color: var(--text-secondary); padding: 16px 0; }
.reinforcements { margin-top: 16px; border-top: 1px solid var(--border); }
.reinforcements summary { cursor: pointer; padding: 12px 0; color: var(--accent); font-size: 13px; }
.reinforcements summary > span { color: var(--text-secondary); margin-left: 5px; }
.reinforcements > button { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; text-align: left; margin-bottom: 6px; font-size: 13px; }
.reinforcements small { display: block; color: var(--text-secondary); font-size: 11px; }
.add-copy { display: flex; align-items: center; gap: 3px; white-space: nowrap; font-size: 11px; color: var(--accent); }
.target-instruction { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 12px; border: 1px solid var(--accent-border); background: var(--bg-secondary); font-size: 13px; position: sticky; top: 0; z-index: 6; }
.target-instruction > button { margin-left: auto; padding: 4px; border: none; background: none; }
.combat-start { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 40px 16px; text-align: center; }
.combat-start h2 { font-family: var(--font-display); font-size: 25px; font-weight: 400; }
.combat-start p { color: var(--text-secondary); max-width: 400px; }
@media (max-width: 1350px) { .combat-tracker { height: auto; } .combat-workbench { grid-template-columns: minmax(240px, 1fr) minmax(240px, 1fr); flex: none; } .roster-column { max-height: 70dvh; } .reference-column { grid-column: 1 / -1; border-left: none; border-top: 1px solid var(--border); padding: 18px 0 0; overflow-y: visible; } }
@media (max-width: 750px) { .combat-workbench { grid-template-columns: minmax(0, 1fr); } .reference-column { grid-column: auto; } }
</style>
