<script setup lang="ts">
import { X, ArrowRight, ShieldHalf } from '@lucide/vue'
import type { Combatant } from '~/server/utils/db'
import type { EncounterAction, EncounterActionInput, EncounterActionRecord, EncounterActionSource } from '~/types/encounterActions'
import { resolveDaggerheartDamage } from '~/utils/daggerheart'

const props = defineProps<{
  sessionId: number
  fear: number
  combatants: Combatant[]
  action?: EncounterAction
  source?: EncounterActionSource
  sourceName?: string
  initialTargetId?: number
  record?: EncounterActionRecord
}>()
const emit = defineEmits<{ close: []; applied: [record: EncounterActionRecord] }>()
const api = useApi()
const dialog = ref<HTMLElement | null>(null)
const headingId = useId()
const draft = ref<EncounterActionRecord | null>(props.record ?? null)
const pending = ref(false)
const error = ref('')
const targetId = ref(props.initialTargetId ? String(props.initialTargetId) : '')
const advantage = ref<'normal' | 'advantage' | 'disadvantage'>('normal')
const useArmor = ref(false)
const action = computed(() => draft.value?.action ?? props.action)
const readOnly = computed(() => draft.value?.status === 'applied')
const needsSync = computed(() => draft.value?.pcSyncPending === true)
const isAttack = computed(() => action.value?.type === 'attack')
const targets = computed(() => props.combatants.filter(c => c.currentHp > 0
  && (!isAttack.value || c.isPlayer)
  && !(props.source?.kind === 'adversary' && props.source.combatantId === c.id)))
const sufficientFear = computed(() => props.fear >= (action.value?.fearCost ?? 0))
const canPreview = computed(() => !!props.source && !!props.action && props.action.type !== 'passive'
  && sufficientFear.value && (!isAttack.value || targets.value.some(c => c.id === Number(targetId.value))))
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
  nextTick(() => dialog.value?.querySelector<HTMLElement>('[data-initial-focus]:not([disabled])')?.focus())
}
async function prepare() {
  if (pending.value || !canPreview.value || !props.source || !props.action) return
  pending.value = true
  error.value = ''
  try {
    const input: EncounterActionInput = { sessionId: props.sessionId, source: props.source, actionId: props.action.id }
    if (targetId.value) input.targetId = Number(targetId.value)
    if (isAttack.value) input.advantage = advantage.value
    draft.value = await api.post<EncounterActionRecord>('/api/combat/actions', input)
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
  if (!draft.value || pending.value || (readOnly.value && !needsSync.value) || (!readOnly.value && !sufficientFear.value)) return
  pending.value = true
  error.value = ''
  const armorChoice = readOnly.value ? draft.value.useArmor : useArmor.value
  try {
    draft.value = await api.post<EncounterActionRecord>(`/api/combat/actions/${draft.value.id}/apply`, { sessionId: props.sessionId, useArmor: armorChoice })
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
    <div class="action-overlay" @click.self="close">
      <section ref="dialog" class="action-dialog" role="dialog" aria-modal="true" :aria-labelledby="headingId">
        <header>
          <span class="eyebrow">{{ readOnly ? 'Recorded' : 'Use' }} {{ action?.type }}</span>
          <button type="button" aria-label="Close action" :data-initial-focus="readOnly && !needsSync ? '' : undefined" :disabled="pending" @click="close"><X :size="19" /></button>
        </header>
        <p class="source-name">{{ draft?.sourceName ?? sourceName }}</p>
        <h2 :id="headingId">{{ action?.name }}</h2>
        <div v-if="(action?.fearCost ?? 0) > 0" class="fear-summary">
          <strong>{{ action?.fearCost }} Fear</strong>
          <span v-if="readOnly && draft?.fearBefore !== null">{{ draft?.fearBefore }} <ArrowRight :size="13" /> {{ draft?.fearAfter }}</span>
          <span v-else>{{ fear }} available · spent only on Apply</span>
        </div>
        <p v-if="error" class="action-error" role="alert">{{ error }}</p>
        <p v-if="!readOnly && !sufficientFear" class="action-error" role="alert">Not enough Fear. This action needs {{ action?.fearCost }}; {{ fear }} available.</p>
        <p v-if="action?.trigger" class="trigger">When: {{ action.trigger }}</p>
        <WikilinkBody v-if="action?.description" :text="action.description" />
        <form v-if="!draft" @submit.prevent="prepare">
          <label>{{ isAttack ? 'Target player' : 'Target (optional)' }}
            <select v-model="targetId" data-initial-focus :disabled="pending" :required="isAttack">
              <option value="">{{ isAttack ? 'Choose a player' : 'No target / scene-wide' }}</option>
              <option v-for="c in targets" :key="c.id" :value="String(c.id)">{{ targetLabel(c) }}</option>
            </select>
          </label>
          <template v-if="isAttack">
            <p class="attack-stats">{{ (action?.modifier ?? 0) >= 0 ? '+' : '' }}{{ action?.modifier }} to hit · {{ action?.damage }} {{ action?.damageType }} · {{ action?.range }}</p>
            <label>Roll mode<select v-model="advantage" :disabled="pending"><option value="normal">Normal</option><option value="advantage">Advantage</option><option value="disadvantage">Disadvantage</option></select></label>
          </template>
          <p v-else class="help">Resolve the effect and any required rolls at the table. Applying records the action{{ (action?.fearCost ?? 0) > 0 ? ' and spends Fear' : '' }}; it does not infer HP, conditions, Stress, or other effects from the description.</p>
          <footer><button type="button" :disabled="pending" @click="close">Cancel</button><button class="primary" type="submit" :disabled="pending || !canPreview">{{ pending ? 'Preparing...' : isAttack ? 'Roll attack & damage' : 'Review action' }}</button></footer>
        </form>
        <template v-else>
          <div v-if="draft.attack && draft.target" class="attack-result">
            <p><strong>{{ draft.attack.total }}</strong> vs {{ draft.target.name }} · Evasion {{ draft.target.evasion }} <b>{{ draft.hit ? 'Hit' : 'Miss' }}</b></p>
            <p class="roll-detail">{{ draft.attack.expression }} · {{ draft.attack.dice.flatMap(die => die.values).join(', ') }}</p>
            <template v-if="draft.damage">
              <p><strong>{{ draft.damage.total }}</strong> {{ draft.action.damageType }} damage <span class="roll-detail">({{ draft.damage.expression }} · {{ draft.damage.dice.flatMap(die => die.values).join(', ') }})</span></p>
              <p class="roll-detail">Major ≥ {{ draft.target.thresholdMajor }} · Severe ≥ {{ draft.target.thresholdSevere }}</p>
              <label v-if="canUseArmor && !readOnly" class="armor-choice"><input v-model="useArmor" type="checkbox" :disabled="pending" /><ShieldHalf :size="16" /> Player uses armor for this hit</label>
              <p v-if="canUseArmor && !readOnly" class="help">Confirm with the player; armor slots are managed at the table.</p>
              <p v-if="readOnly && draft.useArmor" class="help">Armor used at the table.</p>
              <p class="hp-result">{{ draft.target.currentHp }} <ArrowRight :size="16" /> {{ hpAfter }} HP · {{ preview?.hpLoss }} HP lost</p>
            </template>
          </div>
          <p v-else class="help">{{ draft.target ? `Target: ${draft.target.name}. ` : '' }}Effects are resolved manually at the table.</p>
          <p class="help">{{ readOnly ? `Saved to the timeline. This is the recorded action${(action?.fearCost ?? 0) > 0 ? ' and Fear spend' : ''}.` : `Nothing has changed yet. Apply to ${(action?.fearCost ?? 0) > 0 ? 'spend Fear and ' : ''}record this action.` }}</p>
          <footer v-if="!readOnly || needsSync">
            <button v-if="!readOnly" :disabled="pending" @click="close">Cancel</button>
            <button class="primary" data-initial-focus :disabled="pending || (!readOnly && !sufficientFear)" @click="apply">{{ pending ? 'Applying...' : needsSync ? 'Retry character sync' : 'Apply action' }}</button>
          </footer>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.action-overlay { position: fixed; inset: 0; z-index: 250; background: rgba(3, 9, 15, .78); display: flex; align-items: center; justify-content: center; padding: 20px; }
.action-dialog { width: 560px; max-width: 100%; max-height: 90dvh; overflow-y: auto; padding: 24px; background: var(--bg-secondary); border: 1px solid var(--accent-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-overlay); }
header, footer, .fear-summary, .fear-summary > span, .hp-result, .armor-choice { display: flex; align-items: center; gap: 8px; }
header { justify-content: space-between; }
header button { background: none; border: none; padding: 4px; color: var(--text-secondary); }
.eyebrow { font-size: 11px; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 1px; }
.source-name { margin-top: 20px; font-size: 12px; color: var(--text-secondary); }
h2 { font: 400 27px var(--font-display); margin: 6px 0 14px; overflow-wrap: anywhere; }
.fear-summary { justify-content: space-between; flex-wrap: wrap; padding: 12px 0; border-top: 1px solid var(--accent-border); border-bottom: 1px solid var(--border); margin-bottom: 16px; font-size: 12px; font-variant-numeric: tabular-nums; }
.fear-summary strong { color: var(--accent); font-size: 16px; }
.fear-summary span, .help, .trigger, .attack-stats, .roll-detail { color: var(--text-secondary); font-size: 12px; line-height: 1.6; }
.trigger { margin-bottom: 10px; }
.action-dialog :deep(.wikilink-body) { font-size: 14px; line-height: 1.6; margin-bottom: 16px; }
form { display: grid; gap: 14px; }
label { display: grid; gap: 6px; font-size: 12px; color: var(--text-secondary); }
select { width: 100%; font-size: 14px; }
footer { justify-content: flex-end; margin-top: 20px; }
footer button { min-height: 36px; font-size: 13px; }
.primary { color: var(--accent); background: var(--accent-bg); border-color: var(--accent-border); }
.action-error { color: var(--red); padding: 10px; background: var(--red-bg); border-left: 2px solid var(--red); font-size: 13px; margin-bottom: 12px; }
.attack-result { display: grid; gap: 10px; margin-bottom: 18px; font-size: 14px; }
.attack-result strong { font-size: 24px; }
.attack-result b { margin-left: 8px; color: var(--accent); }
.armor-choice input { width: 16px; height: 16px; }
.hp-result { padding-top: 12px; border-top: 1px solid var(--border); font-variant-numeric: tabular-nums; }
button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (max-width: 600px) { .action-overlay { padding: 10px; } .action-dialog { padding: 18px; } }
</style>
