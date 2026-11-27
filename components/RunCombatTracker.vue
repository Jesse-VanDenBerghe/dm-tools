<script setup lang="ts">
import { Plus, Minus, Swords, ArrowRight, X } from '@lucide/vue'
import type { Combatant, CombatState } from '~/server/utils/db'
import type { TokenImage } from '~/server/utils/tableTokens'
import { combatantLabel } from '~/utils/combatLabel'
import { canTarget as canTargetPair } from '~/utils/combatTarget'
import type { AdversaryInput, DeathMoveType, SessionReference } from '~/types/daggerheart'
import type { CombatProfile } from '~/types/combat'
import { revealOwner } from '~/utils/revealOwner'
import type { EncounterAction } from '~/types/encounterActions'
import type { EntitySearchResult } from '~/types/entities'
import { npcStatBlock } from '~/utils/encounter'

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
  'add-library': [entity: { slug: string; source: 'adversary' | 'npc'; count: number }]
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
const libraryOpen = ref(false)
const STANDARD_CONDITIONS = ['Hidden', 'Restrained', 'Vulnerable']
const conditionsOf = (c: Combatant) => c.conditions.split(',').map(v => v.trim()).filter(Boolean)
const customCondition = ref('')
function toggleCondition(c: Combatant, condition: string) {
  const now = conditionsOf(c)
  const next = now.includes(condition) ? now.filter(v => v !== condition) : [...now, condition]
  emit('update-combatant', c.id, { conditions: next.join(',') })
}
function addCondition(c: Combatant) {
  const condition = customCondition.value.trim()
  customCondition.value = ''
  if (condition && !conditionsOf(c).includes(condition)) toggleCondition(c, condition)
}
// same rule as the combatant card: PC Stress is not tracked here
function adjust(c: Combatant, field: 'currentHp' | 'currentStress', delta: number) {
  const max = field === 'currentHp' ? c.maxHp : c.maxStress
  emit('update-combatant', c.id, { [field]: Math.max(0, Math.min(max, c[field] + delta)) })
}
const { images: adversaryArt } = useTokenImages('adversary_token')
const { images: npcArt } = useTokenImages('npc_token')
const fightable = (e: EntitySearchResult) => e.entityType !== 'npc' || !!npcStatBlock({ ...e.data, slug: e.slug })
// copies to add per library row, 1–100 like the roster pull
const libraryCounts = ref<Record<string, number>>({})
const countKey = (e: EntitySearchResult) => `${e.entityType}:${e.slug}`
const countOf = (e: EntitySearchResult) => libraryCounts.value[countKey(e)] ?? 1
function stepCount(e: EntitySearchResult, delta: number) {
  libraryCounts.value = { ...libraryCounts.value, [countKey(e)]: Math.min(100, Math.max(1, countOf(e) + delta)) }
}
function addLibrary(e: EntitySearchResult) {
  libraryOpen.value = false
  emit('add-library', { slug: e.slug, source: e.entityType === 'npc' ? 'npc' : 'adversary', count: countOf(e) })
  libraryCounts.value = {}
}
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
      <button class="primary-action ui-btn-outline" @click="emit('start-combat')"><Swords :size="14" /> Start combat</button>
      <button v-if="!combatants.some(c => c.isPlayer)" class="add-btn ui-text-btn" @click="emit('add-pc')"><Plus :size="14" /> Add a player character</button>
    </div>
    <template v-else>
      <header class="combat-header ui-section-heading">
        <div><Swords :size="18" /><h2>Combat</h2><span class="active-mark ui-chip">Active</span></div>
        <button class="end-btn ui-text-btn danger" @click="emit('end-combat')">End combat</button>
      </header>
      <div v-if="targetingId !== null && targeting" class="target-instruction" role="status">
        <strong>{{ label(targeting) }}</strong><ArrowRight :size="16" />
        <span>Choose {{ targeting.isPlayer ? 'an adversary' : 'a player' }} to target.</span>
        <button class="cancel-target" aria-label="Cancel targeting" @click="targetingId = null"><X :size="16" /></button>
      </div>
      <div class="combat-workbench" :class="{ 'with-map': !!$slots.map }">
        <div v-if="$slots.map" class="map-stage"><slot name="map" /></div>
        <section v-for="group in groups" :key="group.name" class="roster-column" :class="{ adversaries: !group.isPlayer }">
          <header class="column-header ui-section-heading"><h3>{{ group.name }}</h3><span class="ui-section-meta">{{ group.combatants.length }}</span></header>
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
            <p v-if="!group.combatants.length" class="empty-roster ui-muted">{{ group.isPlayer ? 'No player characters yet.' : 'No adversaries in this combat.' }}</p>
          </div>
          <button v-if="group.isPlayer" class="add-btn ui-text-btn" @click="emit('add-pc')"><Plus :size="14" /> Add player character</button>
          <template v-else>
            <details v-if="preparedAdversaries?.length" class="reinforcements">
              <summary class="ui-label ui-label-accent">Add from prepared <span>{{ preparedAdversaries.length }}</span></summary>
              <button v-for="reference in preparedAdversaries" :key="reference.id" class="ui-row prepared-row" @click="emit('add-prepared', reference)">
                <span class="prepared-name">{{ reference.label }}<small class="ui-row-meta">{{ reference.maxHp }} HP · {{ reference.thresholdMajor }}/{{ reference.thresholdSevere }}</small></span>
                <span class="add-copy"><Plus :size="14" /> Add copy</span>
              </button>
            </details>
            <div v-if="libraryOpen" class="library-picker">
              <EntitySearch :entity-types="['adversary', 'npc']" :filter="fightable" :excluded-statuses="['draft', 'retired']" placeholder="Find an adversary or NPC with a stat block..." selection-hint="add" step-keys @select="addLibrary" @step="stepCount" @close="libraryOpen = false">
                <template #leading="{ entity }">
                  <ArtStrip :image="(entity.entityType === 'npc' ? npcArt : adversaryArt)[entity.slug]" :entity-type="entity.entityType" />
                </template>
                <template #actions="{ entity }">
                  <span class="library-count" role="group" :aria-label="`Copies of ${entity.data.name ?? entity.slug}`">
                    <button type="button" class="ui-text-btn" :disabled="countOf(entity) <= 1" aria-label="One fewer" @click="stepCount(entity, -1)"><Minus :size="14" /></button>
                    <span class="count-value">{{ countOf(entity) }}</span>
                    <button type="button" class="ui-text-btn" :disabled="countOf(entity) >= 100" aria-label="One more" @click="stepCount(entity, 1)"><Plus :size="14" /></button>
                  </span>
                </template>
              </EntitySearch>
            </div>
            <button v-else class="add-btn ui-text-btn" @click="libraryOpen = true"><Plus :size="14" /> Add from library</button>
            <AdversaryForm v-if="showAddForm" submit-label="Add to combat" @submit="submitAdd" @cancel="showAddForm = false" />
            <button v-else class="add-btn ui-text-btn" @click="showAddForm = true"><Plus :size="14" /> Create quick adversary</button>
          </template>
        </section>
        <aside :key="selected?.id ?? 'empty'" class="reference-column">
          <header class="column-header ui-section-heading"><h3>Reference</h3></header>
          <template v-if="selected">
            <div class="reference-heading">
              <span class="reference-kind ui-label">{{ selected.isPlayer ? 'Player character' : 'Adversary' }}</span>
              <h2>{{ label(selected) }}</h2>
              <RevealToggle :owner="revealOwner(selected)" :name="label(selected)" :art-url="tokenImages?.[selected.id]?.url" />
              <button class="primary-action ui-btn-outline" :disabled="selected.currentHp <= 0" @click="beginTargeting(selected)">Act against <ArrowRight :size="14" /></button>
              <button v-if="selected.pcSlug" class="character-link ui-text-btn" @click="emit('open-pc', selected.pcSlug)">Open character sheet</button>
            </div>
            <div class="reference-resources">
              <div class="resource">
                <span class="ui-label">Health</span><strong>{{ selected.currentHp }} / {{ selected.maxHp }}</strong>
                <button type="button" class="ui-text-btn" :aria-label="`Decrease ${label(selected)} health`" :disabled="selected.currentHp <= 0" @click="adjust(selected, 'currentHp', -1)"><Minus :size="14" /></button>
                <button type="button" class="ui-text-btn" :aria-label="`Increase ${label(selected)} health`" :disabled="selected.currentHp >= selected.maxHp" @click="adjust(selected, 'currentHp', 1)"><Plus :size="14" /></button>
              </div>
              <div v-if="!selected.isPlayer" class="resource">
                <span class="ui-label">Stress</span><strong>{{ selected.currentStress }} / {{ selected.maxStress }}</strong>
                <button type="button" class="ui-text-btn" :aria-label="`Decrease ${label(selected)} stress`" :disabled="selected.currentStress <= 0" @click="adjust(selected, 'currentStress', -1)"><Minus :size="14" /></button>
                <button type="button" class="ui-text-btn" :aria-label="`Increase ${label(selected)} stress`" :disabled="selected.currentStress >= selected.maxStress" @click="adjust(selected, 'currentStress', 1)"><Plus :size="14" /></button>
              </div>
              <button type="button" class="ui-text-btn accent-btn" @click="emit('damage', selected.id)">Damage</button>
            </div>
            <div class="reference-conditions" role="group" :aria-label="`${label(selected)} conditions`">
              <button
                v-for="condition in [...STANDARD_CONDITIONS, ...conditionsOf(selected).filter(v => !STANDARD_CONDITIONS.includes(v))]" :key="condition"
                type="button" class="ui-chip condition" :class="{ on: conditionsOf(selected).includes(condition) }" :aria-pressed="conditionsOf(selected).includes(condition)"
                @click="toggleCondition(selected, condition)"
              >{{ condition }}<template v-if="!STANDARD_CONDITIONS.includes(condition)"> ×</template></button>
              <form class="custom-condition" @submit.prevent="addCondition(selected)">
                <input v-model="customCondition" class="ui-underline-input" aria-label="Other condition" placeholder="Other condition" />
              </form>
            </div>
            <EncounterStatBlock v-if="!selected.isPlayer && profile?.statBlock" entity-type="adversary" :data="profile.statBlock" :show-actions="false" compact />
            <dl v-else class="reference-stats">
              <div><dt class="ui-label">{{ selected.isPlayer ? 'Evasion' : 'Difficulty' }}</dt><dd>{{ selected.evasion }}</dd></div>
              <div><dt class="ui-label">Major / Severe</dt><dd>{{ selected.thresholdMajor }} / {{ selected.thresholdSevere }}</dd></div>
            </dl>
            <CombatActionList
              v-if="!selected.isPlayer && profile?.statBlock"
              :data="profile.statBlock" :fear="state.fear" :disabled="selected.currentHp <= 0"
              @use="action => emit('use-action', selected!.id, action)"
            />
            <WikilinkBody v-if="profile?.features" :text="profile.features" />
            <p v-else class="reference-empty ui-muted">No additional features recorded.</p>
          </template>
          <p v-else class="reference-empty ui-muted">Select a combatant to read its attacks and features.</p>
        </aside>
      </div>
    </template>
  </div>
</template>

<style scoped>
.combat-tracker { display: flex; flex-direction: column; gap: 10px; height: 100%; }
.combat-header, .combat-header > div, .column-header { display: flex; align-items: center; gap: 10px; }
.combat-header { margin-top: 0; }
.combat-header h2, .column-header h3 { margin: 0; font: inherit; color: inherit; }
.combat-header h2 { font-size: 22px; }
.active-mark { color: var(--green); border-color: var(--green); font-family: var(--font-body); }
.end-btn { font-family: var(--font-body); font-size: 12px; color: var(--text-secondary); }
.combat-workbench { display: grid; grid-template-columns: minmax(240px, .9fr) minmax(260px, 1fr) minmax(280px, 1fr); gap: 28px; align-items: stretch; flex: 1; min-height: 0; }
.roster-column, .reference-column { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; }
.roster-column { padding-right: 4px; }
.column-header { margin: 0 0 4px; }
.combatant-list { display: flex; flex-direction: column; }
.reference-column { padding-left: 20px; border-left: 1px solid var(--border); }
.reference-column :deep(.encounter-stat-block > header h3), .reference-column :deep(.encounter-stat-block > header .kind) { display: none; }
.reference-column :deep(.wikilink-body) { margin-top: 18px; font-size: 14px; line-height: 1.65; }
.reference-heading { display: flex; flex-direction: column; align-items: start; gap: 10px; margin: 6px 0 20px; }
.reference-heading h2 { margin: 0; font-family: var(--font-display); font-weight: 400; font-size: 25px; line-height: 1.2; }
.primary-action { font-size: 13px; }
.add-btn { margin-top: 12px; color: var(--accent); }
.add-btn:hover { color: var(--accent-hover); }
.reference-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 0 0 16px; }
.reference-stats dt { margin-bottom: 2px; }
.reference-stats dd { margin: 0; font-family: var(--font-display); font-size: 22px; font-variant-numeric: tabular-nums; }
.reference-empty, .empty-roster { padding: 14px 0; }
.reinforcements { margin-top: 16px; }
.reinforcements summary { cursor: pointer; padding: 8px 0; }
.reinforcements summary > span { color: var(--text-muted); margin-left: 5px; }
.reference-resources { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 22px; margin: 4px 0 14px; }
.reference-resources .resource { display: flex; align-items: center; gap: 6px; }
.reference-resources strong { min-width: 5ch; font-variant-numeric: tabular-nums; color: var(--text-primary); }
.reference-resources .ui-text-btn { padding: 4px; }
.reference-resources .accent-btn { color: var(--accent); padding: 4px 0; }
.reference-conditions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 0 16px; }
.reference-conditions .condition { cursor: pointer; background: none; font-size: 12px; padding: 3px 10px; }
.reference-conditions .condition:hover { border-color: var(--purple); }
.reference-conditions .condition.on { color: var(--purple); border-color: var(--purple); background: var(--purple-bg); }
.reference-conditions .custom-condition input { width: 130px; font-size: 12px; padding: 3px 0; }
.library-count { display: inline-flex; align-items: center; gap: 2px; }
.library-count button { padding: 4px; }
.count-value { min-width: 2ch; text-align: center; font-variant-numeric: tabular-nums; color: var(--text-primary); }
.library-picker { margin-top: 8px; border: 1px solid var(--border); border-radius: var(--radius-md); max-height: 360px; overflow: auto; }
.prepared-row { width: 100%; justify-content: space-between; padding: 10px 8px; border: none; border-radius: 0; background: none; text-align: left; font-size: 13px; }
.prepared-row:hover { background: var(--accent-bg); }
.prepared-row small { display: block; }
.add-copy { display: flex; align-items: center; gap: 3px; white-space: nowrap; font-size: 12px; color: var(--accent); }
.target-instruction {
  display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 10px 12px; font-size: 13px; position: sticky; top: 0; z-index: 6;
  background: linear-gradient(90deg, var(--accent-bg), transparent 85%), var(--bg-primary); box-shadow: inset 2px 0 0 var(--accent);
}
.target-instruction svg { color: var(--accent); }
.cancel-target { margin-left: auto; display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; padding: 0; border: none; background: none; color: var(--text-secondary); }
.cancel-target:hover { color: var(--text-primary); }
.combat-start { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 40px 16px; text-align: center; }
.combat-start > svg { color: var(--accent); }
.combat-start h2 { margin: 0; font-family: var(--font-display); font-size: 25px; font-weight: 400; }
.combat-start p { margin: 0; color: var(--text-secondary); }
.combat-start .add-btn { margin-top: 0; }
/* map view: map over the two rosters, Reference beside both and kept in view while the tab scrolls */
.combat-workbench.with-map { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(300px, .8fr); grid-template-areas: "map map reference" "party adversaries reference"; align-items: start; flex: none; }
.with-map .map-stage { grid-area: map; min-width: 0; }
.with-map .roster-column { grid-area: party; max-height: none; overflow-y: visible; }
.with-map .roster-column.adversaries { grid-area: adversaries; }
/* shortcut: 360px ≈ run header + timeline bar + padding; measure the scroller if that chrome changes */
.with-map .reference-column { grid-area: reference; position: sticky; top: 0; max-height: calc(100dvh - 360px); }
@media (max-width: 1350px) { .combat-tracker { height: auto; } .combat-workbench { grid-template-columns: minmax(240px, 1fr) minmax(240px, 1fr); flex: none; } .roster-column { max-height: 70dvh; } .reference-column { grid-column: 1 / -1; border-left: none; border-top: 1px solid var(--border); padding: 18px 0 0; overflow-y: visible; } }
@media (max-width: 750px) { .combat-workbench { grid-template-columns: minmax(0, 1fr); } .reference-column { grid-column: auto; } }
@media (max-width: 1100px) {
  .combat-workbench.with-map { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-areas: "map map" "reference reference" "party adversaries"; }
  .with-map .reference-column { position: static; max-height: none; border-left: none; padding-left: 0; }
}
@media (max-width: 750px) { .combat-workbench.with-map { grid-template-columns: minmax(0, 1fr); grid-template-areas: "map" "reference" "party" "adversaries"; } }
</style>
