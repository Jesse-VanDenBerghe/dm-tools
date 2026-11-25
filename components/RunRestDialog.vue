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
      <div v-if="visible" class="dialog-overlay" @click.self="close">
        <div class="dialog-panel">
          <header>
            <div>
              <span>Downtime</span>
              <h2>Record a rest</h2>
            </div>
            <button title="Close" @click="close"><X :size="16" /></button>
          </header>

          <div class="rest-options">
            <label>Rest type
              <select v-model="kind"><option value="short">Short rest</option><option value="long">Long rest</option></select>
            </label>
            <label>Fear gained
              <input v-model.number="fearGain" type="number" min="0" max="12" />
            </label>
          </div>

          <div v-if="pcs.length" class="party-recovery">
            <div class="recovery-head"><span>Character</span><span>HP healed</span></div>
            <div v-for="combatant in pcs" :key="combatant.id" class="recovery-row">
              <strong>{{ combatant.name }}</strong>
              <input v-model.number="values(combatant.id).hpRecovery" :aria-label="`${combatant.name} HP healed`" type="number" min="0" />
            </div>
            <p class="player-bookkeeping">Players manage Hope, Stress, and armor repair at the table.</p>
          </div>

          <input v-model="moves" placeholder="Downtime moves chosen" />
          <input v-model="projectNotes" placeholder="Project or repair notes" />

          <div v-if="countdowns.length" class="countdown-options">
            <span>Advance during rest</span>
            <label v-for="countdown in countdowns" :key="countdown.id">
              <input v-model="countdownIds" type="checkbox" :value="countdown.id" /> {{ countdown.label }}
            </label>
          </div>

          <footer>
            <button class="cancel" @click="close">Cancel</button>
            <button class="record" @click="record">Record rest</button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.dialog-overlay {
  position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center;
  padding: 24px; background: rgba(0, 0, 0, .68);
}
.dialog-panel {
  width: min(720px, 94vw); max-height: 88vh; overflow-y: auto;
  background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-lg);
  box-shadow: var(--shadow-overlay);
}
header { display: flex; justify-content: space-between; align-items: flex-start; padding: 18px 20px; border-bottom: 1px solid var(--border); }
header span { color: var(--accent); font-size: 8px; text-transform: uppercase; letter-spacing: 1.5px; }
h2 { margin: 2px 0 0; font-family: var(--font-display); font-size: 22px; font-weight: 400; }
header button { border: none; background: none; color: var(--text-muted); padding: 4px; }
.rest-options { display: grid; grid-template-columns: 1fr 120px; gap: 10px; padding: 16px 20px 10px; }
label { display: flex; flex-direction: column; gap: 4px; color: var(--text-muted); font-size: 9px; }
input, select { width: 100%; padding: 7px 9px; font-size: 11px; }
.party-recovery { margin: 8px 20px 14px; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.recovery-head, .recovery-row { display: grid; grid-template-columns: minmax(140px, 1fr) 110px; gap: 8px; align-items: center; }
.recovery-head { padding: 8px 0; color: var(--text-secondary); font-size: 11px; text-transform: uppercase; letter-spacing: .7px; }
.recovery-row { padding: 7px 0; border-top: 1px solid rgba(30, 48, 64, .55); }
.recovery-row strong { color: var(--text-primary); font-size: 13px; font-weight: 500; }
.player-bookkeeping { margin: 8px 20px 14px; color: var(--text-secondary); font-size: 12px; }
.dialog-panel > input { display: block; width: calc(100% - 40px); margin: 8px 20px; }
.countdown-options { display: flex; flex-wrap: wrap; gap: 7px 14px; padding: 10px 20px; }
.countdown-options > span { width: 100%; color: var(--accent); font-size: 9px; text-transform: uppercase; letter-spacing: 1px; }
.countdown-options label { flex-direction: row; align-items: center; }
.countdown-options input { width: auto; }
footer { display: flex; justify-content: flex-end; gap: 8px; padding: 16px 20px; border-top: 1px solid var(--border); }
footer button { padding: 7px 13px; font-size: 11px; }
.cancel { border-color: transparent; background: none; color: var(--text-muted); }
.record { color: var(--green); border-color: rgba(80, 138, 112, .35); background: var(--green-bg); }
@media (max-width: 650px) {
  .recovery-head { display: none; }
  .recovery-row { grid-template-columns: minmax(0, 1fr) 90px; }
}
</style>
