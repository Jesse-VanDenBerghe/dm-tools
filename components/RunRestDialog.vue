<script setup lang="ts">
import { X } from '@lucide/vue'
import type { Combatant } from '~/server/utils/db'
import type { Countdown } from '~/types/daggerheart'

const props = defineProps<{
  visible: boolean
  combatants: Combatant[]
  countdowns: Countdown[]
}>()

const emit = defineEmits<{
  close: []
  record: [payload: Record<string, unknown>]
}>()

const kind = ref<'short' | 'long'>('short')
const fearGain = ref(0)
const moves = ref('')
const projectNotes = ref('')
const countdownIds = ref<number[]>([])
const recovery = ref<Record<number, { hpRecovery: number }>>({})

const pcs = computed(() => props.combatants.filter(combatant => combatant.isPlayer))

function values(id: number) {
  return recovery.value[id] ??= { hpRecovery: 0 }
}

function close() {
  emit('close')
}

function record() {
  emit('record', {
    kind: kind.value,
    fearGain: fearGain.value,
    moves: moves.value.trim(),
    projectNotes: projectNotes.value.trim(),
    countdownIds: countdownIds.value,
    recoveries: pcs.value.map(combatant => ({ combatantId: combatant.id, ...values(combatant.id) })),
  })
  fearGain.value = 0
  moves.value = ''
  projectNotes.value = ''
  countdownIds.value = []
  recovery.value = {}
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="visible" class="ui-dialog-backdrop" @click.self="close">
        <div class="ui-dialog wide">
          <header class="ui-dialog-head">
            <div>
              <span class="ui-label ui-label-accent">Downtime</span>
              <h2 class="ui-dialog-title">Record a rest</h2>
            </div>
            <button class="ui-dialog-close" title="Close" @click="close"><X :size="16" /></button>
          </header>

          <div class="rest-options">
            <div class="ui-field">
              <span class="ui-label">Rest type</span>
              <div class="ui-pills" role="radiogroup" aria-label="Rest type">
                <button type="button" role="radio" class="ui-pill" :class="{ active: kind === 'short' }" :aria-checked="kind === 'short'" @click="kind = 'short'">Short rest</button>
                <button type="button" role="radio" class="ui-pill" :class="{ active: kind === 'long' }" :aria-checked="kind === 'long'" @click="kind = 'long'">Long rest</button>
              </div>
            </div>
            <label class="ui-field fear-field"><span class="ui-label">Fear gained</span>
              <input v-model.number="fearGain" class="ui-underline-input" type="number" min="0" max="12" />
            </label>
          </div>

          <div v-if="pcs.length" class="party-recovery">
            <div class="recovery-head ui-label"><span>Character</span><span>HP healed</span></div>
            <div v-for="combatant in pcs" :key="combatant.id" class="recovery-row">
              <strong>{{ combatant.name }}</strong>
              <input v-model.number="values(combatant.id).hpRecovery" class="ui-underline-input" :aria-label="`${combatant.name} HP healed`" type="number" min="0" />
            </div>
            <p class="ui-help player-bookkeeping">Players manage Hope, Stress, and armor repair at the table.</p>
          </div>

          <input v-model="moves" class="ui-underline-input notes-input" placeholder="Downtime moves chosen" />
          <input v-model="projectNotes" class="ui-underline-input notes-input" placeholder="Project or repair notes" />

          <div v-if="countdowns.length" class="countdown-options">
            <span class="ui-label ui-label-accent">Advance during rest</span>
            <label v-for="countdown in countdowns" :key="countdown.id">
              <input v-model="countdownIds" type="checkbox" :value="countdown.id" /> {{ countdown.label }}
            </label>
          </div>

          <footer class="ui-dialog-foot">
            <button class="ui-text-btn cancel" @click="close">Cancel</button>
            <button class="ui-btn-outline record" @click="record">Record rest</button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.rest-options { display: grid; grid-template-columns: 1fr 120px; gap: 20px; align-items: end; margin-bottom: 18px; }
.party-recovery { margin-bottom: 14px; }
.recovery-head, .recovery-row { display: grid; grid-template-columns: minmax(140px, 1fr) 110px; gap: 8px; align-items: center; }
.recovery-head { padding: 6px 0; border-bottom: 1px solid var(--accent-line); }
.recovery-row { padding: 6px 0; border-bottom: 1px solid var(--border); }
.recovery-row strong { color: var(--text-primary); font-size: 13px; font-weight: 500; }
.player-bookkeeping { margin-top: 8px; }
.notes-input { display: block; margin: 6px 0; }
.countdown-options { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 16px; }
.countdown-options > span { width: 100%; }
.countdown-options label { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-secondary); }
.countdown-options input { accent-color: var(--accent); }
@media (max-width: 650px) {
  .rest-options { grid-template-columns: 1fr; }
  .recovery-head { display: none; }
  .recovery-row { grid-template-columns: minmax(0, 1fr) 90px; }
}
</style>
