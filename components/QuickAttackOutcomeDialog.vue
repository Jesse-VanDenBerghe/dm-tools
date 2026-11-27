<script setup lang="ts">
import { ArrowRight, Check, Shield, ShieldCheck, Swords, X } from '@lucide/vue'
import DamageSeverityPicker from '~/components/DamageSeverityPicker.vue'
import type { Combatant } from '~/server/utils/db'
import type { CombatAttackInput, CombatAttackRecord } from '~/types/combat'
import type { FeatureEvent } from '~/types/encounterActions'
import { eventsFromDamage } from '~/utils/featureOffers'

const props = defineProps<{
  sessionId: number
  attacker?: Combatant
  target: Combatant
}>()
const emit = defineEmits<{
  close: []
  applied: [record?: CombatAttackRecord]
  /** damage without an attack: what happened, so features with a matching When can be offered */
  events: [events: FeatureEvent[]]
}>()

const api = useApi()
const dialog = ref<HTMLElement | null>(null)
const pendingRecord = ref<CombatAttackRecord | null>(null)
const pending = ref(false)
const error = ref('')
const useArmor = ref(false)
const selectedOutcome = ref<'miss' | 'minor' | 'major' | 'severe' | null>(null)
let previousFocus: HTMLElement | null = null

async function applyOutcome() {
  const record = pendingRecord.value
  if (!record || pending.value) return
  pending.value = true
  error.value = ''
  try {
    const applied = await api.post<CombatAttackRecord>(`/api/combat/attacks/${record.id}/apply`, {
      sessionId: props.sessionId,
      useArmor: props.target.isPlayer && useArmor.value,
    })
    emit('applied', applied)
    emit('close')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not apply the selected outcome.'
  } finally {
    pending.value = false
  }
}

function chooseOutcome(tier: 'miss' | 'minor' | 'major' | 'severe') {
  if (pending.value || pendingRecord.value) return
  selectedOutcome.value = tier
  error.value = ''
}

async function submitOutcome() {
  const tier = selectedOutcome.value
  if (!tier || pending.value) return
  if (pendingRecord.value) {
    await applyOutcome()
    return
  }
  pending.value = true
  error.value = ''
  try {
    if (!props.attacker) {
      if (tier === 'miss') return
      const result = await api.post<{ combatant: Combatant }>(`/api/sessions/${props.sessionId}/assist`, {
        action: 'damage',
        combatantId: props.target.id,
        damage: 0,
        stressDamage: 0,
        tier,
        useArmor: props.target.isPlayer && useArmor.value,
      })
      emit('applied')
      if (result?.combatant) emit('events', eventsFromDamage(props.target, result.combatant, tier))
      emit('close')
      return
    }
    const input: CombatAttackInput = {
      sessionId: props.sessionId,
      attackerId: props.attacker.id,
      targetId: props.target.id,
      outcomeTier: tier,
    }
    pendingRecord.value = await api.post<CombatAttackRecord>('/api/combat/attacks', input)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not save the selected outcome.'
  } finally {
    pending.value = false
  }
  if (pendingRecord.value) await applyOutcome()
}

function close() {
  if (!pending.value) emit('close')
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.isComposing) {
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) void submitOutcome()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  } else if (event.key === 'Tab' && dialog.value) {
    const controls = [...dialog.value.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])')]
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
    <div class="ui-dialog-backdrop under-toasts" @click.self="close">
      <section ref="dialog" class="ui-dialog" role="dialog" aria-modal="true" aria-labelledby="outcome-title">
        <header class="ui-dialog-head">
          <span class="ui-label"><Swords :size="13" /> Resolve damage</span>
          <button class="ui-dialog-close" aria-label="Close outcome picker" :disabled="pending" @click="close"><X :size="18" /></button>
        </header>
        <h2 id="outcome-title" class="ui-dialog-title combat-pair">
          <template v-if="attacker"><span>{{ attacker.name }}</span><ArrowRight :size="21" /></template>
          <span>{{ target.name }}</span>
        </h2>
        <p class="ui-help prompt">Choose the damage outcome from the table.<template v-if="attacker"> Or record a miss below the target’s {{ target.isPlayer ? 'evasion' : 'difficulty' }}.</template></p>

        <button v-if="attacker" class="ui-row ui-dialog-choice miss-choice" :class="{ selected: selectedOutcome === 'miss', active: selectedOutcome === 'miss' }" :aria-pressed="selectedOutcome === 'miss'" :disabled="pending || !!pendingRecord" @click="chooseOutcome('miss')">
          <span>Miss</span>
          <strong>{{ target.isPlayer ? 'Evasion' : 'Difficulty' }} {{ target.evasion }}</strong>
          <small>Select a miss</small>
        </button>

        <DamageSeverityPicker
          :threshold-major="target.thresholdMajor"
          :threshold-severe="target.thresholdSevere"
          :selected-tier="selectedOutcome === 'miss' ? null : selectedOutcome"
          :disabled="pending || !!pendingRecord"
          @select="chooseOutcome"
        />

        <label v-if="target.isPlayer" class="ui-row ui-dialog-choice armor-block-choice" :class="{ blocked: useArmor, active: useArmor, disabled: pending || !!pendingRecord }">
          <input v-model="useArmor" type="checkbox" aria-label="Block one tier with armor" :disabled="pending || !!pendingRecord" />
          <span class="armor-shield" aria-hidden="true">
            <ShieldCheck v-if="useArmor" :size="20" />
            <Shield v-else :size="20" />
          </span>
          <span class="armor-copy">
            <strong>Block with armor</strong>
            <small>Reduce damage by one tier</small>
          </span>
          <span class="armor-state" aria-hidden="true">
            <span>{{ useArmor ? 'Blocked' : 'Not blocked' }}</span>
            <span class="armor-check"><Check v-if="useArmor" :size="12" /></span>
          </span>
        </label>

        <p v-if="pendingRecord && error" class="ui-error outcome-error" role="alert">{{ error }}</p>
        <p v-else-if="error" class="ui-error outcome-error" role="alert">{{ error }}</p>
        <p v-if="pendingRecord && error" class="ui-help retry-note">The outcome was saved; retry applying it without creating another entry.</p>
        <footer class="ui-dialog-foot">
          <button class="ui-text-btn" :disabled="pending" @click="close">Cancel</button>
          <button class="ui-btn-outline apply-outcome" :disabled="pending || !selectedOutcome" @click="submitOutcome">
            {{ pending ? 'Applying…' : pendingRecord ? 'Retry outcome' : selectedOutcome === 'miss' ? 'Record miss' : 'Apply damage' }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.combat-pair { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 6px; }
.combat-pair span { flex: 1; overflow-wrap: anywhere; }
.combat-pair svg { flex-shrink: 0; margin-top: 4px; color: var(--accent); }
.prompt { margin-bottom: 14px; }
.miss-choice { justify-content: space-between; margin-bottom: 14px; padding: 12px 8px; }
.miss-choice span { color: var(--text-primary); font-size: 13px; }
.miss-choice strong { color: var(--blue); font-size: 14px; font-weight: 500; font-variant-numeric: tabular-nums; }
.miss-choice small { font-size: 11px; color: var(--text-muted); }
.armor-block-choice { margin-top: 14px; padding: 12px 8px; }
.armor-block-choice input { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); }
.armor-shield { display: grid; place-items: center; flex-shrink: 0; color: var(--blue); }
.blocked .armor-shield, .blocked .armor-state { color: var(--accent); }
.armor-copy { display: flex; flex: 1; flex-direction: column; gap: 2px; }
.armor-copy strong { color: var(--text-primary); font-size: 13px; font-weight: 500; }
.armor-copy small { color: var(--text-muted); font-size: 11px; }
.armor-state { display: flex; align-items: center; gap: 8px; color: var(--text-muted); font-size: 11px; }
.armor-check { display: grid; place-items: center; width: 16px; height: 16px; flex-shrink: 0; border: 1px solid var(--border-hover); border-radius: 4px; }
.blocked .armor-check { color: var(--bg-secondary); border-color: var(--accent); background: var(--accent); }
.outcome-error { margin-top: 14px; }
.retry-note { margin-top: 6px; }
@media (max-width: 600px) { .miss-choice { flex-wrap: wrap; } }
@media (max-width: 380px) { .armor-state > span:first-child { display: none; } }
</style>
