<script setup lang="ts">
import { ArrowRight, Check, Shield, ShieldCheck, Swords, X } from '@lucide/vue'
import DamageSeverityPicker from '~/components/DamageSeverityPicker.vue'
import type { Combatant } from '~/server/utils/db'
import type { CombatAttackInput, CombatAttackRecord } from '~/types/combat'

const props = defineProps<{
  sessionId: number
  attacker?: Combatant
  target: Combatant
}>()
const emit = defineEmits<{
  close: []
  applied: [record?: CombatAttackRecord]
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
      await api.post(`/api/sessions/${props.sessionId}/assist`, {
        action: 'damage',
        combatantId: props.target.id,
        damage: 0,
        stressDamage: 0,
        tier,
        useArmor: props.target.isPlayer && useArmor.value,
      })
      emit('applied')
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
    <div class="outcome-overlay" @click.self="close">
      <section ref="dialog" class="outcome-dialog" role="dialog" aria-modal="true" aria-labelledby="outcome-title">
        <header>
          <span class="eyebrow"><Swords :size="14" /> Resolve damage</span>
          <button class="close-btn" aria-label="Close outcome picker" :disabled="pending" @click="close"><X :size="19" /></button>
        </header>
        <h2 id="outcome-title" class="combat-pair">
          <template v-if="attacker"><span>{{ attacker.name }}</span><ArrowRight :size="21" /></template>
          <span>{{ target.name }}</span>
        </h2>
        <p class="prompt">Choose the damage outcome from the table.<template v-if="attacker"> Or record a miss below the target’s {{ target.isPlayer ? 'evasion' : 'difficulty' }}.</template></p>

        <button v-if="attacker" class="miss-choice" :class="{ selected: selectedOutcome === 'miss' }" :aria-pressed="selectedOutcome === 'miss'" :disabled="pending || !!pendingRecord" @click="chooseOutcome('miss')">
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

        <label v-if="target.isPlayer" class="armor-block-choice" :class="{ blocked: useArmor, disabled: pending || !!pendingRecord }">
          <input v-model="useArmor" type="checkbox" aria-label="Block one tier with armor" :disabled="pending || !!pendingRecord" />
          <span class="armor-shield" aria-hidden="true">
            <ShieldCheck v-if="useArmor" :size="24" />
            <Shield v-else :size="24" />
          </span>
          <span class="armor-copy">
            <strong>Block with armor</strong>
            <small>Reduce damage by one tier</small>
          </span>
          <span class="armor-state" aria-hidden="true">
            <span>{{ useArmor ? 'Blocked' : 'Not blocked' }}</span>
            <span class="armor-check"><Check v-if="useArmor" :size="14" /></span>
          </span>
        </label>

        <p v-if="pendingRecord && error" class="outcome-error" role="alert">{{ error }}</p>
        <p v-else-if="error" class="outcome-error" role="alert">{{ error }}</p>
        <p v-if="pendingRecord && error" class="retry-note">The outcome was saved; retry applying it without creating another entry.</p>
        <footer>
          <button :disabled="pending" @click="close">Cancel</button>
          <button class="primary-action apply-outcome" :disabled="pending || !selectedOutcome" @click="submitOutcome">
            {{ pending ? 'Applying…' : pendingRecord ? 'Retry outcome' : selectedOutcome === 'miss' ? 'Record miss' : 'Apply damage' }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.outcome-overlay {
  position: fixed;
  inset: 0;
  z-index: 250;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(3, 9, 15, .78);
}
.outcome-dialog {
  width: 520px;
  max-width: 100%;
  padding: 24px;
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-lg);
  background: var(--bg-secondary);
  box-shadow: var(--shadow-overlay);
}
header, .eyebrow, footer, .combat-pair {
  display: flex;
  align-items: center;
  gap: 10px;
}
header { justify-content: space-between; }
.eyebrow {
  color: var(--text-secondary);
  font-size: 11px;
  letter-spacing: 1px;
  text-transform: uppercase;
}
.close-btn { border: 0; background: none; color: var(--text-secondary); }
.combat-pair {
  margin: 20px 0 8px;
  align-items: flex-start;
  font: 400 25px/1.2 var(--font-display);
}
.combat-pair span { flex: 1; overflow-wrap: anywhere; }
.combat-pair svg { flex-shrink: 0; margin-top: 4px; color: var(--accent); }
.prompt { margin: 0 0 18px; color: var(--text-secondary); font-size: 13px; }
.armor-block-choice {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 18px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-tertiary);
  cursor: pointer;
}
.armor-block-choice:hover:not(.disabled) { border-color: var(--blue); }
.armor-block-choice.blocked { border-color: var(--accent); background: var(--accent-bg); }
.armor-block-choice:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 3px; }
.armor-block-choice.disabled { opacity: .6; cursor: default; }
.armor-block-choice input { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); }
.armor-shield { display: grid; place-items: center; width: 40px; height: 40px; flex-shrink: 0; border-radius: var(--radius-sm); color: var(--blue); background: var(--blue-bg); }
.blocked .armor-shield { color: var(--accent); background: var(--accent-bg); }
.armor-copy { display: flex; flex: 1; flex-direction: column; gap: 3px; }
.armor-copy strong { color: var(--text-primary); font-size: 13px; font-weight: 600; }
.armor-copy small { color: var(--text-secondary); font-size: 11px; line-height: 1.4; }
.armor-state { display: flex; align-items: center; gap: 8px; color: var(--text-secondary); font-size: 11px; }
.blocked .armor-state { color: var(--accent); }
.armor-check { display: grid; place-items: center; width: 20px; height: 20px; flex-shrink: 0; border: 1px solid var(--border-hover); border-radius: 5px; }
.blocked .armor-check { color: var(--bg-secondary); border-color: var(--accent); background: var(--accent); }
.miss-choice {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 16px;
  padding: 11px 12px;
  border: 1px dashed var(--border-hover);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}
.miss-choice:hover:not(:disabled) { border-color: var(--blue); background: color-mix(in srgb, var(--blue) 8%, transparent); }
.miss-choice.selected { border-color: var(--blue); background: var(--blue-bg); }
.miss-choice:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.miss-choice:disabled { opacity: .6; cursor: default; }
.miss-choice span { color: var(--text-primary); font-size: 12px; font-weight: 600; }
.miss-choice strong { color: var(--blue); font-size: 14px; font-variant-numeric: tabular-nums; }
.miss-choice small { font-size: 10px; }
.outcome-error { margin: 14px 0 0; padding: 9px 11px; border-left: 2px solid var(--red); background: var(--red-bg); color: var(--red); font-size: 12px; }
.retry-note { color: var(--text-secondary); font-size: 11px; }
footer { justify-content: flex-end; margin-top: 20px; }
footer button { min-height: 36px; font-size: 13px; }
.primary-action { color: var(--accent); background: var(--accent-bg); border-color: var(--accent-border); }
@media (max-width: 600px) {
  .outcome-overlay { padding: 10px; }
  .outcome-dialog { padding: 18px; }
  .miss-choice { flex-wrap: wrap; justify-content: center; }
}
@media (max-width: 380px) {
  .armor-block-choice { gap: 9px; padding: 10px; }
  .armor-state > span:first-child { display: none; }
}
</style>
