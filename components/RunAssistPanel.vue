<script setup lang="ts">
import { Check, ChevronDown, Clock3, Eye, EyeOff, Gauge, HelpCircle, Plus, RotateCcw, Trash2, Users, Wrench } from '@lucide/vue'
import type { Combatant } from '~/server/utils/db'
import { TABLE_VISIBILITIES, type DaggerheartAssistState } from '~/types/daggerheart'

const props = defineProps<{
  state: DaggerheartAssistState
  combatants: Combatant[]
  pcCount: number
}>()

const emit = defineEmits<{
  action: [action: string, payload: Record<string, unknown>]
}>()
const api = useApi()
const threads = ref<Array<{ id: number; title: string }>>([])
onMounted(async () => {
  threads.value = await api.get<Array<{ id: number; title: string }>>('/api/threads?status=active')
})

const expanded = ref<string | null>('spotlight')
const countdownLabel = ref('')
const countdownType = ref('standard')
const countdownScope = ref('session')
const countdownMax = ref(4)
const countdownFollowUp = ref(false)
const dynamicTicks = ref<Record<number, number>>({})
const watchKind = ref('reminder')
const watchLabel = ref('')
const watchThreadId = ref<number | null>(null)
const referenceType = ref('adversary')
const referenceLabel = ref('')
const referenceDetails = ref('')
const restKind = ref('short')
const restCombatantId = ref<number | null>(null)
const restHp = ref(0)
const restStress = ref(0)
const restArmor = ref(0)
const restFear = ref(0)
const restMoves = ref('')
const restProject = ref('')
const restCountdowns = ref<number[]>([])

const budget = computed(() => (3 * props.pcCount) + 2)
const currentSpotlight = computed(() => props.state.spotlight[0])

const triggers = [
  { label: 'Roll with Fear', prompts: ['Show an unwelcome truth', 'Spend a resource', 'Shift the situation'] },
  { label: 'Failure', prompts: ['Escalate the danger', 'Offer a hard choice', 'Separate their goals'] },
  { label: 'Golden opportunity', prompts: ['Act decisively', 'Advance a threat', 'Put something valued at risk'] },
  { label: 'Players look to GM', prompts: ['Reveal what changes', 'Invite a reaction', 'Move the spotlight'] },
]
const activeTrigger = ref<string | null>(null)

function toggle(section: string) {
  expanded.value = expanded.value === section ? null : section
}

function createCountdown() {
  if (!countdownLabel.value.trim()) return
  emit('action', 'countdown-create', {
    label: countdownLabel.value.trim(),
    type: countdownType.value,
    scope: countdownScope.value,
    max: countdownMax.value,
    createFollowUp: countdownFollowUp.value,
  })
  countdownLabel.value = ''
  countdownFollowUp.value = false
}

function createWatch() {
  if (watchKind.value === 'thread' && watchThreadId.value) {
    const thread = threads.value.find(t => t.id === watchThreadId.value)
    if (!thread) return
    emit('action', 'watch-create', { kind: 'thread', label: thread.title, threadId: thread.id })
    watchThreadId.value = null
    return
  }
  if (!watchLabel.value.trim()) return
  emit('action', 'watch-create', { kind: watchKind.value, label: watchLabel.value.trim() })
  watchLabel.value = ''
}

function createReference() {
  if (!referenceLabel.value.trim()) return
  emit('action', 'reference-create', {
    referenceType: referenceType.value,
    label: referenceLabel.value.trim(),
    details: referenceDetails.value.trim(),
  })
  referenceLabel.value = ''
  referenceDetails.value = ''
}

function recordRest() {
  emit('action', 'rest', {
    kind: restKind.value,
    combatantId: restCombatantId.value,
    hpRecovery: restHp.value,
    stressRecovery: restStress.value,
    armorRepair: restArmor.value,
    fearGain: restFear.value,
    moves: restMoves.value,
    projectNotes: restProject.value,
    countdownIds: restCountdowns.value,
  })
  restHp.value = 0
  restStress.value = 0
  restArmor.value = 0
  restFear.value = 0
  restMoves.value = ''
  restProject.value = ''
  restCountdowns.value = []
}
</script>

<template>
  <div class="assist-panel">
    <section class="assist-section">
      <button class="section-toggle" @click="toggle('spotlight')">
        <span><Eye :size="12" /> Spotlight</span>
        <span class="section-summary">{{ currentSpotlight?.actorName ?? 'Unassigned' }}</span>
        <ChevronDown :size="12" :class="{ rotated: expanded === 'spotlight' }" />
      </button>
      <div v-if="expanded === 'spotlight'" class="section-body">
        <div class="spotlight-buttons">
          <button @click="emit('action', 'spotlight', { actorType: 'gm', actorName: 'GM' })">GM</button>
          <button
            v-for="combatant in combatants"
            :key="combatant.id"
            @click="emit('action', 'spotlight', {
              actorType: combatant.isPlayer ? 'pc' : 'adversary',
              actorName: combatant.name,
              actorRef: combatant.pcSlug ?? String(combatant.id),
            })"
          >{{ combatant.name }}</button>
        </div>
        <div v-if="state.spotlight.length" class="spotlight-history">
          <span v-for="entry in state.spotlight.slice(0, 6)" :key="entry.id">{{ entry.actorName }}</span>
        </div>
      </div>
    </section>

    <section class="assist-section">
      <button class="section-toggle" @click="toggle('moves')">
        <span><Gauge :size="12" /> GM move cues</span>
        <ChevronDown :size="12" :class="{ rotated: expanded === 'moves' }" />
      </button>
      <div v-if="expanded === 'moves'" class="section-body">
        <div class="trigger-grid">
          <button
            v-for="trigger in triggers"
            :key="trigger.label"
            :class="{ active: activeTrigger === trigger.label }"
            @click="activeTrigger = activeTrigger === trigger.label ? null : trigger.label"
          >{{ trigger.label }}</button>
        </div>
        <div v-if="activeTrigger" class="move-prompts">
          <button
            v-for="move in triggers.find(t => t.label === activeTrigger)?.prompts"
            :key="move"
            @click="emit('action', 'gm-move', { trigger: activeTrigger, move }); activeTrigger = null"
          >{{ move }}</button>
        </div>
      </div>
    </section>

    <section class="assist-section">
      <button class="section-toggle" @click="toggle('countdowns')">
        <span><Clock3 :size="12" /> Countdowns</span>
        <span class="section-summary">{{ state.countdowns.length }}</span>
        <ChevronDown :size="12" :class="{ rotated: expanded === 'countdowns' }" />
      </button>
      <div v-if="expanded === 'countdowns'" class="section-body">
        <div v-for="countdown in state.countdowns" :key="countdown.id" class="countdown-row">
          <div class="countdown-main">
            <strong>{{ countdown.label }}</strong>
            <span>{{ countdown.type }} · {{ countdown.scope }}</span>
          </div>
          <span class="countdown-value">{{ countdown.current }}/{{ countdown.max }}</span>
          <input
            v-if="countdown.type === 'dynamic'"
            v-model.number="dynamicTicks[countdown.id]"
            class="micro-input"
            type="number"
            min="1"
            aria-label="Tick amount"
          />
          <button title="Tick" @click="emit('action', 'countdown-tick', { countdownId: countdown.id, amount: dynamicTicks[countdown.id] || 1 })">+</button>
          <button :title="`Table: ${countdown.tableVisibility}`" @click="emit('action', 'countdown-visibility', { countdownId: countdown.id, tableVisibility: TABLE_VISIBILITIES[(TABLE_VISIBILITIES.indexOf(countdown.tableVisibility) + 1) % TABLE_VISIBILITIES.length] })">
            <component :is="{ hidden: EyeOff, mystery: HelpCircle, shown: Eye }[countdown.tableVisibility]" :size="10" />
          </button>
          <button title="Reset" @click="emit('action', 'countdown-reset', { countdownId: countdown.id })"><RotateCcw :size="10" /></button>
          <button title="Delete" @click="emit('action', 'countdown-delete', { countdownId: countdown.id })"><Trash2 :size="10" /></button>
        </div>
        <div class="inline-form countdown-form">
          <input v-model="countdownLabel" placeholder="New countdown" @keydown.enter="createCountdown" />
          <select v-model="countdownType">
            <option v-for="type in ['standard', 'dynamic', 'looping', 'increasing', 'decreasing']" :key="type">{{ type }}</option>
          </select>
          <select v-model="countdownScope">
            <option value="session">session</option>
            <option value="scene">scene</option>
            <option value="campaign">campaign</option>
          </select>
          <input v-model.number="countdownMax" class="number-input" type="number" min="1" />
          <label class="tiny-check"><input v-model="countdownFollowUp" type="checkbox" /> follow-up</label>
          <button @click="createCountdown"><Plus :size="11" /></button>
        </div>
      </div>
    </section>

    <section class="assist-section">
      <button class="section-toggle" @click="toggle('watch')">
        <span><Eye :size="12" /> Watch items</span>
        <span class="section-summary">{{ state.watchItems.length }}</span>
        <ChevronDown :size="12" :class="{ rotated: expanded === 'watch' }" />
      </button>
      <div v-if="expanded === 'watch'" class="section-body">
        <div v-for="item in state.watchItems" :key="item.id" class="watch-row">
          <span class="watch-kind">{{ item.kind }}</span>
          <span>{{ item.label }}</span>
          <button @click="emit('action', 'watch-resolve', { watchItemId: item.id })"><Check :size="10" /></button>
        </div>
        <div class="inline-form">
          <select v-model="watchKind">
            <option value="reminder">reminder</option>
            <option value="entity">entity</option>
            <option value="thread">thread</option>
          </select>
          <select v-if="watchKind === 'thread'" v-model.number="watchThreadId">
            <option :value="null">Choose thread</option>
            <option v-for="thread in threads" :key="thread.id" :value="thread.id">{{ thread.title }}</option>
          </select>
          <input v-else v-model="watchLabel" :placeholder="watchKind === 'entity' ? 'Entity name (or pin from search)' : 'Pin a reminder'" @keydown.enter="createWatch" />
          <button @click="createWatch"><Plus :size="11" /></button>
        </div>
      </div>
    </section>

    <section class="assist-section">
      <button class="section-toggle" @click="toggle('references')">
        <span><Users :size="12" /> Encounter kit</span>
        <span class="section-summary">{{ budget }} Battle Points</span>
        <ChevronDown :size="12" :class="{ rotated: expanded === 'references' }" />
      </button>
      <div v-if="expanded === 'references'" class="section-body">
        <p class="budget-note">Prep budget: (3 × {{ pcCount }} PCs) + 2 = <strong>{{ budget }}</strong>. Reference only; never enforced.</p>
        <div v-for="reference in state.references" :key="reference.id" class="reference-card">
          <span class="watch-kind">{{ reference.referenceType }}</span>
          <strong>{{ reference.label }}</strong>
          <span v-if="reference.details">{{ reference.details }}</span>
          <button @click="emit('action', 'reference-delete', { referenceId: reference.id })"><Trash2 :size="10" /></button>
        </div>
        <div class="inline-form reference-form">
          <select v-model="referenceType"><option>adversary</option><option>environment</option></select>
          <input v-model="referenceLabel" placeholder="Name" />
          <input v-model="referenceDetails" placeholder="HP, thresholds, feature cue…" @keydown.enter="createReference" />
          <button @click="createReference"><Plus :size="11" /></button>
        </div>
      </div>
    </section>

    <section class="assist-section">
      <button class="section-toggle" @click="toggle('rest')">
        <span><Wrench :size="12" /> Rest assistant</span>
        <ChevronDown :size="12" :class="{ rotated: expanded === 'rest' }" />
      </button>
      <div v-if="expanded === 'rest'" class="section-body rest-form">
        <div class="inline-form">
          <select v-model="restKind"><option value="short">short rest</option><option value="long">long rest</option></select>
          <select v-model.number="restCombatantId">
            <option :value="null">Party / no combatant</option>
            <option v-for="c in combatants" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <div class="rest-values">
          <label>HP +<input v-model.number="restHp" type="number" min="0" /></label>
          <label>Stress −<input v-model.number="restStress" type="number" min="0" /></label>
          <label>Armor +<input v-model.number="restArmor" type="number" min="0" /></label>
          <label>Fear +<input v-model.number="restFear" type="number" min="0" max="12" /></label>
        </div>
        <input v-model="restMoves" class="wide-input" placeholder="Chosen downtime moves" />
        <input v-model="restProject" class="wide-input" placeholder="Project or repair notes" />
        <div v-if="state.countdowns.length" class="countdown-checks">
          <label v-for="countdown in state.countdowns" :key="countdown.id">
            <input v-model="restCountdowns" type="checkbox" :value="countdown.id" /> advance {{ countdown.label }}
          </label>
        </div>
        <button class="record-btn" @click="recordRest">Record rest</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.assist-panel { display: flex; flex-direction: column; border-top: 1px solid var(--border); }
.assist-section { border-bottom: 1px solid var(--border); }
.section-toggle {
  width: 100%; display: flex; align-items: center; gap: 8px;
  padding: 8px 12px; border: none; background: none; color: var(--text-secondary);
  font: inherit; font-size: 11px; cursor: pointer; text-align: left;
}
.section-toggle > span:first-child { display: inline-flex; align-items: center; gap: 6px; color: var(--accent); }
.section-summary { margin-left: auto; color: var(--text-muted); font-size: 9px; }
.section-toggle svg:last-child { transition: transform .15s; }
.section-toggle .rotated { transform: rotate(180deg); }
.section-body { padding: 0 12px 10px; display: flex; flex-direction: column; gap: 7px; }
.spotlight-buttons, .trigger-grid, .move-prompts { display: flex; flex-wrap: wrap; gap: 4px; }
.spotlight-buttons button, .trigger-grid button, .move-prompts button, .countdown-row button,
.watch-row button, .reference-card button, .inline-form button, .record-btn {
  border: 1px solid var(--border); background: none; color: var(--text-secondary);
  border-radius: var(--radius-sm); font: inherit; font-size: 10px; padding: 4px 7px; cursor: pointer;
}
.spotlight-buttons button:hover, .trigger-grid button.active, .move-prompts button:hover { color: var(--accent); border-color: var(--accent); }
.spotlight-history { display: flex; gap: 5px; color: var(--text-muted); font-size: 9px; overflow: hidden; }
.spotlight-history span + span::before { content: '←'; margin-right: 5px; opacity: .4; }
.move-prompts { padding-left: 7px; border-left: 2px solid rgba(208, 152, 92, .35); }
.countdown-row { display: flex; gap: 5px; align-items: center; }
.countdown-main { min-width: 0; flex: 1; display: flex; flex-direction: column; }
.countdown-main strong { color: var(--text-primary); font-size: 11px; font-weight: 500; }
.countdown-main span, .budget-note { color: var(--text-muted); font-size: 9px; margin: 0; }
.countdown-value { color: var(--purple); font-family: var(--font-display); font-size: 13px; }
.micro-input, .number-input { width: 38px !important; }
.inline-form { display: flex; gap: 4px; align-items: center; }
.inline-form input, .inline-form select, .wide-input, .rest-values input {
  min-width: 0; flex: 1; background: var(--bg-tertiary); border: 1px solid var(--border);
  border-radius: var(--radius-sm); color: var(--text-primary); font: inherit; font-size: 10px; padding: 4px 6px;
}
.inline-form select { flex: 0 1 78px; }
.tiny-check, .countdown-checks label { color: var(--text-muted); font-size: 9px; white-space: nowrap; }
.watch-row, .reference-card { display: flex; align-items: center; gap: 6px; color: var(--text-secondary); font-size: 10px; }
.watch-row > span:nth-child(2), .reference-card > span:nth-child(3) { flex: 1; }
.watch-kind { color: var(--accent); font-size: 8px; text-transform: uppercase; letter-spacing: .7px; }
.reference-card { padding: 5px 6px; background: rgba(208, 152, 92, .04); border-radius: var(--radius-sm); }
.reference-card strong { color: var(--text-primary); font-weight: 500; }
.reference-form { flex-wrap: wrap; }
.reference-form input:last-of-type { flex-basis: 100px; }
.rest-values { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.rest-values label { color: var(--text-muted); font-size: 9px; display: flex; align-items: center; gap: 2px; }
.rest-values input { width: 34px; }
.countdown-checks { display: flex; flex-wrap: wrap; gap: 4px 10px; }
.record-btn { align-self: flex-end; color: var(--green); border-color: rgba(80, 138, 112, .35); }
</style>
