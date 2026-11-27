<script setup lang="ts">
import { X, ArrowRight, ShieldHalf } from '@lucide/vue'
import type { Combatant } from '~/server/utils/db'
import type { TokenImage } from '~/server/utils/tableTokens'
import type { EncounterAction, EncounterActionInput, EncounterActionRecord, EncounterActionSource, FeatureStep } from '~/types/encounterActions'
import { resolveDaggerheartDamage } from '~/utils/daggerheart'
import { choosePaths, combatantFacts, describeFeature, describePredicate, evalPredicate, hasCheckBranch, readSteps, stepsUseTargets } from '~/utils/encounterActions'

const props = defineProps<{
  sessionId: number
  fear: number
  combatants: Combatant[]
  action?: EncounterAction
  source?: EncounterActionSource
  sourceName?: string
  initialTargetId?: number
  record?: EncounterActionRecord
  /** why this was offered, e.g. "this adversary hits with an attack" */
  reason?: string
  /** token art by combatant id, for the target tiles */
  tokenImages?: Record<number, TokenImage>
}>()
const emit = defineEmits<{ close: []; applied: [record: EncounterActionRecord] }>()
const api = useApi()
const dialog = ref<HTMLElement | null>(null)
const headingId = useId()
const draft = ref<EncounterActionRecord | null>(props.record ?? null)
const pending = ref(false)
const error = ref('')
const targetId = ref(props.initialTargetId ? String(props.initialTargetId) : '')
const targetIds = ref<number[]>(props.initialTargetId ? [props.initialTargetId] : [])
// prefilled from the template; edits here only change this use
const steps = ref<FeatureStep[]>(JSON.parse(JSON.stringify(props.action?.steps ?? [])))
const stepState = computed(() => {
  try { return { steps: readSteps(steps.value), error: '' } } catch (cause) {
    return { steps: [], error: cause instanceof Error ? cause.message.replace('Invalid encounter action: ', 'Check the steps: ') : 'Check the steps.' }
  }
})
const planSteps = computed(() => draft.value?.steps ?? stepState.value.steps)
// once exactly one target is picked (or dragged onto), the plan names them instead of "each target"
const planLines = computed(() => action.value ? describeFeature({ ...action.value, steps: planSteps.value }, {
  source: draft.value?.sourceName ?? props.sourceName,
  targets: chosenTargets.value.length === 1 ? targetLabel(chosenTargets.value[0]!) : undefined,
}) : [])
// decisions made at the table: reaction-roll results per target, and an option per choose step
const outcomes = ref<Record<string, 'success' | 'fail'>>({})
const choices = ref<Record<string, number>>({})
const chooseSteps = computed(() => choosePaths(planSteps.value))
const needsOutcomes = computed(() => !!action.value?.check || hasCheckBranch(planSteps.value))
const advantage = ref<'normal' | 'advantage' | 'disadvantage'>('normal')
const ROLL_MODES = [{ value: 'disadvantage', label: 'Disadvantage' }, { value: 'normal', label: 'Normal' }, { value: 'advantage', label: 'Advantage' }]
const useArmor = ref(false)
const action = computed(() => draft.value?.action ?? props.action)
const readOnly = computed(() => draft.value?.status === 'applied')
const needsSync = computed(() => draft.value?.pcSyncPending === true)
const isAttack = computed(() => action.value?.type === 'attack')
// no Targets line: attacks pick one; steps that never touch a target need none; a feature with no steps keeps optional targets to record who it was aimed at
const pick = computed(() => action.value?.targets?.pick ?? (isAttack.value ? 'one'
  : planSteps.value.length && !action.value?.check && !stepsUseTargets(planSteps.value) ? 'none' : 'many'))
const targets = computed(() => {
  const side = action.value?.targets?.side ?? (isAttack.value ? 'pc' : 'any')
  return props.combatants.filter(c => c.currentHp > 0
    && (side === 'any' || (side === 'pc') === c.isPlayer)
    && !(props.source?.kind === 'adversary' && props.source.combatantId === c.id))
})
if (pick.value === 'all' && !props.initialTargetId) targetIds.value = targets.value.map(c => c.id)
const chosenTargets = computed(() => isAttack.value
  ? targets.value.filter(c => c.id === Number(targetId.value))
  : pick.value === 'none' ? [] : targets.value.filter(c => targetIds.value.includes(c.id)))
const maxTargets = computed(() => (pick.value === 'many' ? action.value?.targets?.count : undefined))
// "Only if" is advice: it warns per target, you can still go ahead
const sourceCombatant = computed(() => props.source?.kind === 'adversary' ? props.combatants.find(c => c.id === (props.source as { combatantId: number }).combatantId) : undefined)
const ifWarnings = computed(() => {
  const test = action.value?.if
  if (!test || draft.value) return []
  const facts = (t?: Combatant) => new Set([...(sourceCombatant.value ? combatantFacts('source', sourceCombatant.value) : []), ...(t ? combatantFacts('target', t) : [])])
  const list = chosenTargets.value.length ? chosenTargets.value : [undefined]
  return list.filter(t => !evalPredicate(test, facts(t))).map(t => `Only if ${describePredicate(test)}: not true${t ? ` for ${targetLabel(t)}` : ''}`)
})
const decisionsDone = computed(() => (!needsOutcomes.value || chosenTargets.value.every(t => outcomes.value[String(t.id)]))
  && chooseSteps.value.every(c => choices.value[c.path] !== undefined))
const sufficientFear = computed(() => props.fear >= (action.value?.fearCost ?? 0))
const usable = computed(() => !!props.action && (props.action.type !== 'passive' || !!props.action.steps?.length))
const canPreview = computed(() => !!props.source && usable.value
  && sufficientFear.value && !stepState.value.error && (!isAttack.value || chosenTargets.value.length === 1)
  && (isAttack.value || decisionsDone.value))
function toggleTarget(id: number, on: boolean) {
  if (pick.value === 'one') targetIds.value = on ? [id] : []
  else targetIds.value = on ? [...targetIds.value, id] : targetIds.value.filter(t => t !== id)
}
const canUseArmor = computed(() => !!draft.value?.hit && !!draft.value.target?.isPlayer
  && (draft.value.damage?.total ?? 0) > 0)
const preview = computed(() => {
  if (!draft.value?.target || !draft.value.attack) return null
  return draft.value.resolution ?? resolveDaggerheartDamage({
    damage: draft.value.damage?.total ?? 0,
    thresholdMajor: draft.value.target.thresholdMajor,
    thresholdSevere: draft.value.target.thresholdSevere,
    useArmor: useArmor.value,
    armorAvailable: canUseArmor.value,
  })
})
const hpAfter = computed(() => draft.value?.after?.currentHp
  ?? Math.max(0, (draft.value?.target?.currentHp ?? 0) - (preview.value?.hpLoss ?? 0)))
let previousFocus: HTMLElement | null = null

function targetLabel(c: Combatant): string {
  const copies = props.combatants.filter(other => other.name === c.name)
  return copies.length > 1 ? `${c.name} ${copies.findIndex(other => other.id === c.id) + 1}` : c.name
}
function focusPrimary() {
  nextTick(() => {
    const el = dialog.value?.querySelector<HTMLElement>('[data-initial-focus]:not([disabled])')
    // a chip group takes focus on its selected (tabbable) chip
    ;(el?.matches('[role=radiogroup]') ? el.querySelector<HTMLElement>('[tabindex="0"]') : el)?.focus()
  })
}
async function prepare() {
  if (pending.value || !canPreview.value || !props.source || !props.action) return
  pending.value = true
  error.value = ''
  try {
    const attack = isAttack.value
    const input: EncounterActionInput = { sessionId: props.sessionId, source: props.source, actionId: props.action.id, steps: stepState.value.steps }
    if (attack) {
      input.targetId = Number(targetId.value)
      input.advantage = advantage.value
    } else {
      input.targetIds = chosenTargets.value.map(c => c.id)
    }
    draft.value = await api.post<EncounterActionRecord>('/api/combat/actions', input)
    // nothing to review for non-attacks: apply right away
    if (!attack) {
      pending.value = false
      await apply()
      return
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not prepare this action.'
  } finally {
    pending.value = false
    focusPrimary()
  }
}
function syncFailure(cause: unknown): boolean {
  if (!cause || typeof cause !== 'object' || !('data' in cause) || !cause.data || typeof cause.data !== 'object') return false
  const data = 'data' in cause.data ? cause.data.data : cause.data
  return !!data && typeof data === 'object' && 'applied' in data && data.applied === true
    && 'actionId' in data && data.actionId === draft.value?.id
}
async function apply() {
  if (!draft.value || pending.value || (readOnly.value && !needsSync.value) || (!readOnly.value && (!sufficientFear.value || !decisionsDone.value))) return
  pending.value = true
  error.value = ''
  const armorChoice = readOnly.value ? draft.value.useArmor : useArmor.value
  try {
    const decided = { ...(needsOutcomes.value ? { outcomes: outcomes.value } : {}), ...(chooseSteps.value.length ? { choices: choices.value } : {}) }
    draft.value = await api.post<EncounterActionRecord>(`/api/combat/actions/${draft.value.id}/apply`, { sessionId: props.sessionId, useArmor: armorChoice, ...(readOnly.value ? {} : decided) })
    emit('applied', draft.value)
    if (!draft.value.pcSyncPending) emit('close')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not apply this action. Retry this saved result.'
    if (syncFailure(cause)) {
      error.value = 'Action applied and Fear spent, but the character sheet could not be saved. Retry sync; HP and Fear will not be applied again.'
      try {
        draft.value = await api.get<EncounterActionRecord>(`/api/combat/actions/${draft.value.id}?sessionId=${props.sessionId}`)
      } catch (reloadError) {
        draft.value = { ...draft.value, status: 'applied', pcSyncPending: true, useArmor: armorChoice }
        error.value += ` Could not reload the record: ${reloadError instanceof Error ? reloadError.message : 'Unknown error'}.`
      }
      emit('applied', draft.value)
    }
  } finally {
    pending.value = false
    focusPrimary()
  }
}
function close() {
  if (!pending.value) emit('close')
}
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  } else if (event.key === 'Tab' && dialog.value) {
    const controls = [...dialog.value.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex="0"]')]
    const first = controls[0]
    const last = controls.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
}
onMounted(() => {
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  document.addEventListener('keydown', onKeydown, true)
  focusPrimary()
})
onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown, true)
  if (previousFocus?.isConnected) previousFocus.focus()
})
</script>

<template>
  <Teleport to="body">
    <div class="ui-dialog-backdrop under-toasts" @click.self="close">
      <section ref="dialog" class="ui-dialog action-dialog" role="dialog" aria-modal="true" :aria-labelledby="headingId">
        <header class="ui-dialog-head">
          <span class="ui-label">{{ readOnly ? 'Recorded' : 'Use' }} {{ action?.type }}</span>
          <button type="button" class="ui-dialog-close" aria-label="Close action" :data-initial-focus="readOnly && !needsSync ? '' : undefined" :disabled="pending" @click="close"><X :size="18" /></button>
        </header>
        <p class="ui-label ui-label-accent source-name">{{ draft?.sourceName ?? sourceName }}</p>
        <h2 :id="headingId" class="ui-dialog-title">{{ action?.name }}</h2>
        <div v-if="(action?.fearCost ?? 0) > 0" class="fear-summary">
          <strong>{{ action?.fearCost }} Fear</strong>
          <span v-if="readOnly && draft?.fearBefore !== null">{{ draft?.fearBefore }} <ArrowRight :size="13" /> {{ draft?.fearAfter }}</span>
          <span v-else>{{ fear }} available · spent only on Apply</span>
        </div>
        <p v-if="error" class="ui-error action-error" role="alert">{{ error }}</p>
        <p v-if="!readOnly && !sufficientFear" class="ui-error action-error" role="alert">Not enough Fear. This action needs {{ action?.fearCost }}; {{ fear }} available.</p>
        <p v-if="reason && !readOnly" class="ui-help reason">Offered because {{ reason }}.</p>
        <p v-if="action?.trigger" class="ui-help trigger">When: {{ action.trigger }}</p>
        <WikilinkBody v-if="action?.description" :text="action.description" />
        <form v-if="!draft" @submit.prevent="prepare">
          <div v-if="isAttack" class="ui-field"><span class="ui-label">Target player</span>
            <ChoiceChips v-if="targets.length" v-model="targetId" label="Target player" art entity-type="pc" :options="targets.map(c => ({ value: String(c.id), label: targetLabel(c), image: tokenImages?.[c.id] }))" :disabled="pending" data-initial-focus />
            <p v-else class="ui-help">No living player to target.</p>
          </div>
          <fieldset v-else-if="pick !== 'none'" class="targets" :disabled="pending">
            <legend class="ui-label">Targets <span class="ui-help">{{ pick === 'one' ? 'pick one' : maxTargets ? `up to ${maxTargets}` : pick === 'all' ? 'everyone in range' : 'optional, any number' }}{{ action?.targets?.range ? ` · within ${action.targets.range}` : '' }}</span></legend>
            <label v-for="(c, i) in targets" :key="c.id" class="target-choice">
              <input :type="pick === 'one' ? 'radio' : 'checkbox'" name="action-targets" :checked="targetIds.includes(c.id)" :disabled="!targetIds.includes(c.id) && !!maxTargets && targetIds.length >= maxTargets" :data-initial-focus="i === 0 ? '' : undefined" @change="toggleTarget(c.id, ($event.target as HTMLInputElement).checked)" />
              <span>{{ targetLabel(c) }}</span><span v-if="c.isPlayer" class="ui-label">PC</span>
            </label>
          </fieldset>
          <p v-for="w in ifWarnings" :key="w" class="ui-help if-warning" role="status">{{ w }}</p>
          <template v-if="isAttack">
            <p class="ui-help attack-stats">{{ (action?.modifier ?? 0) >= 0 ? '+' : '' }}{{ action?.modifier }} to hit · {{ action?.damage }} {{ action?.damageType }} · {{ action?.range }}</p>
            <div class="ui-field"><span class="ui-label">Roll mode</span><ChoiceChips v-model="advantage" label="Roll mode" :options="ROLL_MODES" :disabled="pending" /></div>
          </template>
          <div class="ui-field">
            <span class="ui-label">What happens</span>
            <FeatureLines v-if="planLines.length" class="plan-lines" :lines="planLines" />
            <p v-else class="ui-help">Nothing set up: applying records the use{{ (action?.fearCost ?? 0) > 0 ? ' and spends Fear' : '' }}. Resolve the rest at the table.</p>
            <details class="adjust">
              <summary class="ui-text-btn">Adjust steps for this use</summary>
              <FeatureStepsEditor v-model="steps" :disabled="pending" />
            </details>
            <p v-if="stepState.error" class="ui-error" role="alert">{{ stepState.error }}</p>
          </div>

        <div v-if="!readOnly && (needsOutcomes || chooseSteps.length) && !isAttack" class="decisions">
          <div v-if="needsOutcomes && chosenTargets.length" class="ui-field">
            <span class="ui-label">{{ action?.check ? `${action.check.trait} reaction roll${action.check.difficulty ? ` (${action.check.difficulty})` : ''}` : 'Reaction roll' }}</span>
            <div v-for="t in chosenTargets" :key="t.id" class="outcome-row">
              <span>{{ targetLabel(t) }}</span>
              <button v-for="o in (['success', 'fail'] as const)" :key="o" type="button" class="ui-chip outcome" :class="{ on: outcomes[String(t.id)] === o }" :aria-pressed="outcomes[String(t.id)] === o" :disabled="pending" @click="outcomes = { ...outcomes, [String(t.id)]: o }">{{ o === 'success' ? 'Success' : 'Failure' }}</button>
            </div>
          </div>
          <label v-for="c in chooseSteps" :key="c.path" class="ui-field"><span class="ui-label">{{ c.step.prompt }}</span>
            <select class="ui-underline-input" :value="choices[c.path] ?? ''" :disabled="pending" @change="choices = { ...choices, [c.path]: Number(($event.target as HTMLSelectElement).value) }">
              <option value="" disabled>Choose…</option>
              <option v-for="(o, k) in c.step.options" :key="k" :value="k">{{ o.label }}</option>
            </select>
          </label>
        </div>
          <footer class="ui-dialog-foot"><button type="button" class="ui-text-btn" :disabled="pending" @click="close">Cancel</button><button class="ui-btn-outline" type="submit" :disabled="pending || !canPreview">{{ pending ? (isAttack ? 'Rolling...' : 'Applying...') : isAttack ? 'Roll attack & damage' : 'Apply' }}</button></footer>
        </form>
        <template v-else>
          <div v-if="draft.attack && draft.target" class="attack-result">
            <p><strong>{{ draft.attack.total }}</strong> vs {{ draft.target.name }} · Evasion {{ draft.target.evasion }} <b>{{ draft.hit ? 'Hit' : 'Miss' }}</b></p>
            <p class="ui-help roll-detail">{{ draft.attack.expression }} · {{ draft.attack.dice.flatMap(die => die.values).join(', ') }}</p>
            <template v-if="draft.damage">
              <p><strong>{{ draft.damage.total }}</strong> {{ draft.action.damageType }} damage <span class="roll-detail">({{ draft.damage.expression }} · {{ draft.damage.dice.flatMap(die => die.values).join(', ') }})</span></p>
              <p class="ui-help roll-detail">Major ≥ {{ draft.target.thresholdMajor }} · Severe ≥ {{ draft.target.thresholdSevere }}</p>
              <label v-if="canUseArmor && !readOnly" class="armor-choice"><input v-model="useArmor" type="checkbox" :disabled="pending" /><ShieldHalf :size="16" /> Player uses armor for this hit</label>
              <p v-if="canUseArmor && !readOnly" class="ui-help">Confirm with the player; armor slots are managed at the table.</p>
              <p v-if="readOnly && draft.useArmor" class="ui-help">Armor used at the table.</p>
              <p class="hp-result">{{ draft.target.currentHp }} <ArrowRight :size="16" /> {{ hpAfter }} HP · {{ preview?.hpLoss }} HP lost</p>
            </template>
          </div>
          <p v-else-if="(draft.targets ?? []).length" class="ui-help">Targets: {{ draft.targets!.map(t => t.name).join(', ') }}</p>
          <ul v-if="readOnly && draft.effectResults?.length" class="effect-lines"><li v-for="line in draft.effectResults" :key="line">{{ line }}</li></ul>
          <FeatureLines v-else-if="!readOnly && planLines.length" class="plan-lines" :lines="planLines" />
          <p v-else-if="!draft.attack && readOnly" class="ui-help">Nothing was set up; resolved at the table.</p>

        <div v-if="!readOnly && (needsOutcomes || chooseSteps.length) && isAttack" class="decisions">
          <div v-if="needsOutcomes && chosenTargets.length" class="ui-field">
            <span class="ui-label">{{ action?.check ? `${action.check.trait} reaction roll${action.check.difficulty ? ` (${action.check.difficulty})` : ''}` : 'Reaction roll' }}</span>
            <div v-for="t in chosenTargets" :key="t.id" class="outcome-row">
              <span>{{ targetLabel(t) }}</span>
              <button v-for="o in (['success', 'fail'] as const)" :key="o" type="button" class="ui-chip outcome" :class="{ on: outcomes[String(t.id)] === o }" :aria-pressed="outcomes[String(t.id)] === o" :disabled="pending" @click="outcomes = { ...outcomes, [String(t.id)]: o }">{{ o === 'success' ? 'Success' : 'Failure' }}</button>
            </div>
          </div>
          <label v-for="c in chooseSteps" :key="c.path" class="ui-field"><span class="ui-label">{{ c.step.prompt }}</span>
            <select class="ui-underline-input" :value="choices[c.path] ?? ''" :disabled="pending" @change="choices = { ...choices, [c.path]: Number(($event.target as HTMLSelectElement).value) }">
              <option value="" disabled>Choose…</option>
              <option v-for="(o, k) in c.step.options" :key="k" :value="k">{{ o.label }}</option>
            </select>
          </label>
        </div>
          <p class="ui-help">{{ readOnly ? `Saved to the timeline. This is the recorded action${(action?.fearCost ?? 0) > 0 ? ' and Fear spend' : ''}.` : `Nothing has changed yet. Apply to ${(action?.fearCost ?? 0) > 0 ? 'spend Fear and ' : ''}record this action.` }}</p>
          <footer v-if="!readOnly || needsSync" class="ui-dialog-foot">
            <button v-if="!readOnly" class="ui-text-btn" :disabled="pending" @click="close">Cancel</button>
            <button class="ui-btn-outline" data-initial-focus :disabled="pending || (!readOnly && (!sufficientFear || !decisionsDone))" @click="apply">{{ pending ? 'Applying...' : needsSync ? 'Retry character sync' : 'Apply action' }}</button>
          </footer>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.fear-summary, .fear-summary > span, .hp-result, .armor-choice { display: flex; align-items: center; gap: 8px; }
.source-name { margin: 0 0 4px; }
.action-dialog h2 { margin-bottom: 12px; }
.fear-summary { justify-content: space-between; flex-wrap: wrap; padding: 10px 0; margin-bottom: 14px; border-bottom: 1px solid var(--accent-line); font-size: 12px; font-variant-numeric: tabular-nums; }
.fear-summary strong { color: var(--accent); font-size: 16px; font-weight: 500; }
.fear-summary span { color: var(--text-secondary); }
.trigger { margin-bottom: 10px; }
.action-dialog :deep(.wikilink-body) { font-size: 14px; line-height: 1.6; margin-bottom: 16px; }
form { display: grid; gap: 14px; }
select option { background: var(--bg-secondary); }
.action-error { margin-bottom: 12px; }
.attack-result { display: grid; gap: 10px; margin-bottom: 18px; font-size: 14px; }
.attack-result strong { font-size: 24px; font-weight: 400; }
.attack-result b { margin-left: 8px; color: var(--accent); font-weight: 500; }
.armor-choice { font-size: 13px; color: var(--blue); }
.armor-choice input { width: 16px; height: 16px; accent-color: var(--accent); }
.targets { display: grid; gap: 6px; margin: 0; padding: 0; border: 0; min-width: 0; }
.targets legend { padding: 0; margin-bottom: 4px; }
.targets legend .ui-help { margin-left: 6px; text-transform: none; letter-spacing: 0; }
.target-choice { display: flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; }
.target-choice input { width: 15px; height: 15px; accent-color: var(--accent); }
.reason { margin: -4px 0 8px; color: var(--accent); }
.if-warning { margin: 0; color: var(--red); }
.plan-lines { margin: 4px 0 6px; font-size: 13px; }
.adjust summary { display: inline-block; font-size: 12px; cursor: pointer; list-style: none; }
.adjust[open] summary { margin-bottom: 6px; }
.decisions { display: grid; gap: 12px; margin-bottom: 14px; }
.outcome-row { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.outcome-row > span { min-width: 140px; }
.outcome { cursor: pointer; background: none; }
.outcome.on { color: var(--accent); border-color: var(--accent); background: var(--accent-bg); }
.effect-lines { margin: 0 0 14px; padding-left: 18px; font-size: 14px; line-height: 1.6; }
.pending-lines { color: var(--text-secondary); }
.hp-result { padding-top: 12px; border-top: 1px solid var(--accent-line); font-variant-numeric: tabular-nums; }
</style>
