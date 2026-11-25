<script setup lang="ts">
import { ArrowRight, Swords, X, ShieldHalf } from '@lucide/vue'
import type { Combatant } from '~/server/utils/db'
import type { CombatAttackInput, CombatAttackRecord, CombatProfile } from '~/types/combat'
import type { EncounterAction } from '~/types/encounterActions'
import { resolveDaggerheartDamage } from '~/utils/daggerheart'

const props = defineProps<{
  sessionId: number
  attacker?: Combatant
  target?: Combatant
  attackerLabel?: string
  targetLabel?: string
  attackerProfile?: CombatProfile
  targetProfile?: CombatProfile
  record?: CombatAttackRecord
  fear?: number
}>()
const emit = defineEmits<{ close: []; applied: [record: CombatAttackRecord]; 'use-action': [action: EncounterAction] }>()
const api = useApi()
const dialog = ref<HTMLElement | null>(null)
const headingId = useId()
const draft = ref<CombatAttackRecord | null>(props.record ?? null)
const pending = ref(false)
const error = ref('')
const actionId = ref('standard')
const actionName = ref('Attack')
const advantage = ref<'normal' | 'advantage' | 'disadvantage'>('normal')
const attackTotal = ref<number | string>('')
const damage = ref<number | string>('')
const critical = ref(false)
const useArmor = ref(false)
const readOnly = computed(() => !!props.record || draft.value?.status === 'applied')
const needsSync = computed(() => draft.value?.pcSyncPending === true)
const attacker = computed(() => draft.value?.attacker ?? props.attacker)
const target = computed(() => draft.value?.target ?? props.target)
const chosenAction = computed(() => props.attackerProfile?.actions.find(action => action.id === actionId.value))
const fearCost = computed(() => attacker.value?.isPlayer ? 0 : draft.value?.fearCost ?? chosenAction.value?.fearCost ?? 1)
const sufficientFear = computed(() => (props.fear ?? 0) >= fearCost.value)
const manualHit = computed(() => !!target.value && (critical.value || Number(attackTotal.value) >= target.value.evasion))
const hasNumber = (value: number | string) => String(value).trim() !== '' && Number.isInteger(Number(value))
const canResolve = computed(() => {
  if (!props.attacker || !props.target) return false
  if (!props.attacker.isPlayer) return !!chosenAction.value && sufficientFear.value
  return !!actionName.value.trim() && hasNumber(attackTotal.value)
    && (!manualHit.value || (hasNumber(damage.value) && Number(damage.value) >= 0))
})
const canUseArmor = computed(() => !!draft.value?.hit && draft.value.target.isPlayer
  && (draft.value.damage?.total ?? 0) > 0)
const preview = computed(() => {
  if (!draft.value) return null
  return draft.value.resolution ?? resolveDaggerheartDamage({
    damage: draft.value.damage?.total ?? 0,
    thresholdMajor: draft.value.target.thresholdMajor,
    thresholdSevere: draft.value.target.thresholdSevere,
    useArmor: useArmor.value,
    armorAvailable: canUseArmor.value,
  })
})
const resultingHp = computed(() => draft.value?.after?.currentHp
  ?? Math.max(0, (draft.value?.target.currentHp ?? 0) - (preview.value?.hpLoss ?? 0)))
const effectiveTier = computed(() => {
  if (draft.value?.manualOutcomeTier && draft.value.manualOutcomeTier !== 'miss') return draft.value.manualOutcomeTier
  const loss = preview.value?.hpLoss ?? 0
  return loss === 0 ? 'none' : loss === 1 ? 'minor' : loss === 2 ? 'major' : 'severe'
})
const featureText = computed(() => props.attacker?.isPlayer ? props.targetProfile?.features : props.attackerProfile?.features)
let previousFocus: HTMLElement | null = null

function focusPrimary() {
  nextTick(() => dialog.value?.querySelector<HTMLElement>('[data-initial-focus]:not([disabled])')?.focus())
}
function appliedSyncError(cause: unknown): boolean {
  if (!cause || typeof cause !== 'object' || !('data' in cause) || !cause.data || typeof cause.data !== 'object') return false
  const payload = 'data' in cause.data ? cause.data.data : cause.data
  return !!payload && typeof payload === 'object' && 'applied' in payload && payload.applied === true
    && 'attackId' in payload && payload.attackId === draft.value?.id
}
async function resolveAttack() {
  if (pending.value) return
  error.value = ''
  if (!canResolve.value || !props.attacker || !props.target) {
    error.value = 'Choose a standard attack, or enter the player attack total and final damage.'
    return
  }
  pending.value = true
  try {
    const input: CombatAttackInput = { sessionId: props.sessionId, attackerId: props.attacker.id, targetId: props.target.id }
    if (props.attacker.isPlayer) {
      input.actionName = actionName.value.trim()
      input.attackTotal = Number(attackTotal.value)
      input.damage = manualHit.value ? Number(damage.value) : 0
      input.critical = critical.value
    } else {
      input.actionId = actionId.value
      input.advantage = advantage.value
    }
    draft.value = await api.post<CombatAttackRecord>('/api/combat/attacks', input)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not resolve the attack.'
  } finally {
    pending.value = false
    focusPrimary()
  }
}
async function applyResult() {
  if (!draft.value || (readOnly.value && !needsSync.value) || pending.value || (!readOnly.value && !sufficientFear.value)) return
  pending.value = true
  error.value = ''
  try {
    draft.value = await api.post<CombatAttackRecord>(`/api/combat/attacks/${draft.value.id}/apply`, { sessionId: props.sessionId, useArmor: draft.value.status === 'applied' ? draft.value.useArmor : useArmor.value })
    emit('applied', draft.value)
    if (!draft.value.pcSyncPending) emit('close')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not apply the attack. No new roll is needed; retry this result.'
    if (appliedSyncError(cause) && draft.value) {
      error.value = 'Attack applied and recorded, but the character sheet could not be saved. Retry character sync; HP will not be applied again, and Fear will not be spent again.'
      try {
        draft.value = await api.get<CombatAttackRecord>(`/api/combat/attacks/${draft.value.id}?sessionId=${props.sessionId}`)
      } catch (reloadError) {
        draft.value = { ...draft.value, status: 'applied', pcSyncPending: true, useArmor: useArmor.value }
        error.value += ` The record could not be reloaded: ${reloadError instanceof Error ? reloadError.message : 'Unknown error'}.`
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
    const last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
}
onMounted(() => {
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  document.addEventListener('keydown', onKeydown, true)
  nextTick(() => dialog.value?.querySelector<HTMLElement>('[data-initial-focus]')?.focus())
})
onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown, true)
  if (previousFocus?.isConnected) previousFocus.focus()
})
</script>

<template>
  <Teleport to="body">
    <div class="attack-overlay" @click.self="close">
      <section ref="dialog" class="attack-dialog" role="dialog" aria-modal="true" :aria-labelledby="headingId">
        <header>
          <span class="eyebrow"><Swords :size="14" /> {{ readOnly ? 'Recorded attack' : 'Resolve an attack' }}</span>
          <button class="close-btn" aria-label="Close attack" :data-initial-focus="readOnly && !needsSync ? '' : undefined" :disabled="pending" @click="close"><X :size="19" /></button>
        </header>
        <h2 :id="headingId" class="attack-pair">
          <span>{{ draft?.attacker.name ?? attackerLabel ?? attacker?.name }}</span>
          <ArrowRight :size="22" />
          <span>{{ draft?.target.name ?? targetLabel ?? target?.name }}</span>
        </h2>
        <p v-if="error" class="attack-error" role="alert">{{ error }}</p>
        <div v-if="!attacker?.isPlayer && fearCost > 0 && (!readOnly || draft?.fearCost !== undefined)" class="fear-summary">
          <strong>{{ fearCost }} Fear</strong>
          <span v-if="readOnly && draft?.fearBefore !== undefined">{{ draft.fearBefore }} <ArrowRight :size="13" /> {{ draft.fearAfter }}</span>
          <span v-else>{{ fear ?? 0 }} available · spent only on Apply</span>
        </div>
        <p v-if="!readOnly && !sufficientFear" class="attack-error" role="alert">Not enough Fear. This attack needs {{ fearCost }}; {{ fear ?? 0 }} available.</p>
        <template v-if="!draft">
          <div class="target-stats">
            <div><span>{{ target?.isPlayer ? 'Target evasion' : 'Target difficulty' }}</span><strong>{{ target?.evasion }}</strong></div>
            <div><span>Major threshold</span><strong>{{ target?.thresholdMajor }}</strong></div>
            <div><span>Severe threshold</span><strong>{{ target?.thresholdSevere }}</strong></div>
          </div>
          <form class="attack-form" @submit.prevent="resolveAttack">
            <template v-if="attacker?.isPlayer">
              <p class="form-help">Use the player's rolls from the table. Enter final damage including proficiency, critical damage, and any bonuses.</p>
              <label>Weapon or action<input v-model="actionName" :disabled="pending" maxlength="120" /></label>
              <label>Attack total<input v-model="attackTotal" data-initial-focus type="number" step="1" required :disabled="pending" /></label>
              <label class="checkbox-label"><input v-model="critical" type="checkbox" :disabled="pending" /> Critical success</label>
              <label v-if="manualHit">Final rolled damage<input v-model="damage" type="number" min="0" step="1" required :disabled="pending" /></label>
              <p v-if="hasNumber(attackTotal)" class="manual-outcome">{{ manualHit ? 'Hit: enter the final damage.' : 'Miss: no damage will be applied.' }}</p>
            </template>
            <template v-else>
              <label v-if="attackerProfile?.actions.length">Attack
                <select v-model="actionId" :disabled="pending"><option v-for="action in attackerProfile.actions" :key="action.id" :value="action.id">{{ action.name }}</option></select>
              </label>
              <p v-else class="attack-error">No structured standard attack is available. Add this adversary from the library, or use its Damage controls for a manually resolved action.</p>
              <div v-if="chosenAction" class="action-summary">
                <strong>{{ chosenAction.name }}</strong>
                <span>{{ chosenAction.modifier >= 0 ? '+' : '' }}{{ chosenAction.modifier }} to hit · {{ chosenAction.damage }} {{ chosenAction.damageType }} · {{ chosenAction.range }}</span>
              </div>
              <label>Roll mode<select v-model="advantage" :disabled="pending"><option value="normal">Normal</option><option value="advantage">Advantage</option><option value="disadvantage">Disadvantage</option></select></label>
              <p class="form-help"><template v-if="fearCost > 0">Applying spends this attack's Fear cost, even on a miss. </template>Additional actions are available below; other effects are adjudicated at the table.</p>
              <CombatActionList
                v-if="attackerProfile?.statBlock"
                :data="attackerProfile.statBlock" :fear="fear ?? 0" :disabled="pending"
                @use="action => emit('use-action', action)"
              />
            </template>
            <details v-if="featureText" class="attack-features"><summary>Relevant features (manual)</summary><WikilinkBody :text="featureText" /></details>
            <footer><button type="button" :disabled="pending" @click="close">Cancel</button><button class="primary-action" data-initial-focus type="submit" :disabled="pending || !canResolve">{{ pending ? 'Resolving...' : attacker?.isPlayer ? 'Resolve attack' : 'Roll attack & damage' }}</button></footer>
          </form>
        </template>
        <template v-else>
          <h3 class="action-title">{{ draft.actionName }}</h3>
          <div v-if="!draft.manualOutcomeTier" class="attack-roll">
            <span>{{ draft.attack.manual ? 'Entered attack' : 'Attack roll' }}</span>
            <div v-if="draft.attack.dice.length" class="dice-values"><span v-for="(die, group) in draft.attack.dice" :key="group"><b v-for="(value, index) in die.values" :key="index">{{ value }}<small>d{{ die.sides }}</small></b></span><em>{{ draft.attack.modifier >= 0 ? '+' : '' }}{{ draft.attack.modifier }}</em></div>
            <strong>{{ draft.attack.total }}</strong><span>vs {{ draft.target.evasion }}</span>
            <b class="hit-label" :class="{ miss: !draft.hit }">{{ draft.hit ? draft.attack.critical ? 'Critical hit' : 'Hit' : 'Miss' }}</b>
          </div>
          <p v-else class="manual-outcome">Selected {{ draft.manualOutcomeTier }} outcome · no attack roll entered</p>
          <div v-if="draft.hit && draft.damage" class="damage-result">
            <div class="damage-heading"><span>{{ draft.manualOutcomeTier ? 'Selected outcome' : draft.damage.manual ? 'Entered damage' : draft.damage.expression }}</span><strong>{{ draft.manualOutcomeTier ? `${draft.manualOutcomeTier} damage` : `${draft.damage.total} damage` }}</strong></div>
            <div v-if="draft.damage.dice.length" class="dice-values"><span v-for="(die, group) in draft.damage.dice" :key="group"><b v-for="(value, index) in die.values" :key="index">{{ value }}<small>d{{ die.sides }}</small></b></span><em>{{ draft.damage.modifier >= 0 ? '+' : '' }}{{ draft.damage.modifier }}</em></div>
            <div class="threshold-guide">
              <span :class="{ current: effectiveTier === 'minor' }">Minor<strong>1 HP</strong></span>
              <span :class="{ current: effectiveTier === 'major' }">Major ≥ {{ draft.target.thresholdMajor }}<strong>2 HP</strong></span>
              <span :class="{ current: effectiveTier === 'severe' }">Severe ≥ {{ draft.target.thresholdSevere }}<strong>3 HP</strong></span>
            </div>
            <label v-if="canUseArmor && !readOnly" class="armor-choice"><input v-model="useArmor" type="checkbox" :disabled="pending" /><ShieldHalf :size="16" /> Player uses armor for this hit</label>
            <p v-if="canUseArmor && !readOnly" class="form-help">Confirm with the player. Armor slots are managed at the table, not tracked here.</p>
            <p v-if="draft.useArmor && readOnly" class="armor-used"><ShieldHalf :size="16" /> Armor used at the table</p>
            <p v-if="preview?.armorUsed" class="mitigation-note">{{ preview.tier }} damage → Armor → {{ effectiveTier === 'none' ? 'no damage' : `${effectiveTier} (${preview.hpLoss} HP)` }}</p>
            <div class="hp-result"><span>{{ draft.target.name }}</span><strong>HP {{ draft.target.currentHp }} <ArrowRight :size="17" /> {{ resultingHp }}</strong></div>
          </div>
          <p v-else class="form-help">The attack missed. No HP or armor changes.</p>
          <p class="record-status">{{ needsSync ? 'Saved to the timeline. Character sheet sync is still pending.' : readOnly ? 'Saved to the timeline. These are the recorded rolls and values.' : `Nothing has changed yet. Apply to ${fearCost > 0 ? `spend ${fearCost} Fear, ` : ''}update the target and record the attack.` }}</p>
          <footer v-if="!readOnly || needsSync">
            <button v-if="!readOnly" :disabled="pending" @click="close">Cancel</button>
            <button class="primary-action" data-initial-focus :disabled="pending || (!readOnly && !sufficientFear)" @click="applyResult">{{ pending ? needsSync ? 'Syncing...' : 'Applying...' : needsSync ? 'Retry character sync' : draft.hit ? 'Apply result' : 'Record miss' }}</button>
          </footer>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.attack-overlay { position: fixed; inset: 0; z-index: 250; background: rgba(3, 9, 15, .78); display: flex; align-items: center; justify-content: center; padding: 20px; }
.attack-dialog { width: 560px; max-width: 100%; max-height: 90dvh; overflow-y: auto; background: var(--bg-secondary); border: 1px solid var(--accent-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-overlay); padding: 24px; }
header, .eyebrow, footer, .attack-pair, .attack-roll, .damage-heading, .armor-choice, .armor-used, .hp-result, .hp-result strong { display: flex; align-items: center; gap: 10px; }
header { justify-content: space-between; }
.eyebrow { color: var(--text-secondary); font-size: 11px; text-transform: uppercase; letter-spacing: 1px; }
.close-btn { border: none; background: none; padding: 4px; color: var(--text-secondary); }
.attack-pair { margin: 20px 0; font-family: var(--font-display); font-size: 26px; font-weight: 400; align-items: start; }
.attack-pair span { flex: 1; overflow-wrap: anywhere; }
.attack-pair svg { color: var(--accent); flex-shrink: 0; margin-top: 5px; }
.target-stats { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; padding: 14px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); margin-bottom: 20px; }
.target-stats span { display: block; font-size: 11px; color: var(--text-secondary); }
.target-stats strong { font-size: 23px; font-weight: 500; font-variant-numeric: tabular-nums; }
.attack-form { display: flex; flex-direction: column; gap: 14px; }
.attack-form > label { display: flex; flex-direction: column; gap: 5px; font-size: 12px; color: var(--text-secondary); }
.attack-form .checkbox-label { flex-direction: row; align-items: center; }
.attack-form input, .attack-form select { font-size: 14px; color: var(--text-primary); }
.attack-form input[type="checkbox"] { width: 16px; height: 16px; }
.form-help, .record-status { font-size: 12px; line-height: 1.6; color: var(--text-secondary); }
.record-status { padding-top: 16px; }
.action-summary { padding: 14px; border-left: 2px solid var(--accent); background: var(--accent-bg); }
.action-summary strong, .action-summary span { display: block; }
.action-summary span { margin-top: 5px; color: var(--text-secondary); font-size: 12px; }
.fear-summary, .fear-summary > span { display: flex; align-items: center; gap: 8px; }
.fear-summary { justify-content: space-between; flex-wrap: wrap; margin: 14px 0; font-size: 12px; font-variant-numeric: tabular-nums; }
.fear-summary strong { color: var(--accent); font-size: 16px; }
.fear-summary span { color: var(--text-secondary); }
.attack-features { font-size: 13px; border-top: 1px solid var(--border); padding-top: 12px; }
.attack-features summary { color: var(--text-secondary); cursor: pointer; margin-bottom: 10px; }
footer { justify-content: flex-end; margin-top: 20px; }
footer button { min-height: 36px; font-size: 13px; }
.primary-action { color: var(--accent); background: var(--accent-bg); border-color: var(--accent-border); }
.attack-error { color: var(--red); padding: 10px 12px; border-left: 2px solid var(--red); background: var(--red-bg); font-size: 13px; }
.action-title { font-size: 15px; font-weight: 500; margin: 18px 0; }
.attack-roll { flex-wrap: wrap; font-size: 13px; }
.attack-roll > strong { font-size: 27px; font-variant-numeric: tabular-nums; }
.attack-roll > span { color: var(--text-secondary); }
.hit-label { margin-left: auto; color: var(--green); font-size: 14px; }
.hit-label.miss { color: var(--text-secondary); }
.dice-values, .dice-values > span { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.dice-values b { min-width: 30px; border: 1px solid var(--border-hover); background: var(--bg-tertiary); border-radius: 4px; padding: 4px 6px; text-align: center; font-size: 15px; font-weight: 500; }
.dice-values small { display: block; font-size: 9px; color: var(--text-secondary); }
.dice-values em { font-style: normal; color: var(--text-secondary); }
.damage-result { border-top: 1px solid var(--border); margin-top: 20px; padding-top: 16px; }
.damage-heading { justify-content: space-between; margin-bottom: 12px; font-size: 14px; }
.damage-heading > span { color: var(--text-secondary); }
.threshold-guide { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin: 16px 0; }
.threshold-guide > span { padding: 10px; border: 1px solid var(--border); border-radius: 4px; font-size: 11px; color: var(--text-secondary); }
.threshold-guide strong { display: block; font-size: 16px; font-weight: 500; color: var(--text-primary); }
.threshold-guide .current { border-color: var(--accent); background: var(--accent-bg); }
.armor-choice, .armor-used { font-size: 13px; padding: 10px 0; color: var(--blue); }
.mitigation-note { font-size: 12px; color: var(--blue); text-transform: capitalize; }
.armor-choice input { width: 16px; height: 16px; }
.hp-result { justify-content: space-between; padding-top: 16px; margin-top: 10px; border-top: 1px solid var(--border); font-size: 13px; }
.hp-result strong { font-size: 19px; font-weight: 500; font-variant-numeric: tabular-nums; }
.manual-outcome { font-size: 12px; color: var(--accent); }
@media (max-width: 600px) { .attack-overlay { padding: 10px; } .attack-dialog { padding: 18px; } .attack-pair { font-size: 22px; } .target-stats { gap: 8px; } .target-stats span { font-size: 10px; } }
</style>
