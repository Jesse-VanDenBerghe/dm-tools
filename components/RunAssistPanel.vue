<script setup lang="ts">
import { Check, Clock3, Eye, EyeOff, HelpCircle, Pin, Plus, RotateCcw, Trash2 } from '@lucide/vue'
import { TABLE_VISIBILITIES, type DaggerheartAssistState } from '~/types/daggerheart'

const props = defineProps<{
  state: DaggerheartAssistState
}>()

const emit = defineEmits<{
  action: [action: string, payload: Record<string, unknown>]
}>()

const api = useApi()
const threads = ref<Array<{ id: number; title: string }>>([])
onMounted(async () => {
  threads.value = await api.get<Array<{ id: number; title: string }>>('/api/threads?status=active')
})

const countdownLabel = ref('')
const countdownType = ref('standard')
const countdownScope = ref('session')
const countdownMax = ref(4)
const countdownFollowUp = ref(false)
const dynamicTicks = ref<Record<number, number>>({})
const watchKind = ref('reminder')
const watchLabel = ref('')
const watchThreadId = ref<number | null>(null)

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
    const thread = threads.value.find(item => item.id === watchThreadId.value)
    if (!thread) return
    emit('action', 'watch-create', { kind: 'thread', label: thread.title, threadId: thread.id })
    watchThreadId.value = null
    return
  }
  if (!watchLabel.value.trim()) return
  emit('action', 'watch-create', { kind: watchKind.value, label: watchLabel.value.trim() })
  watchLabel.value = ''
}

</script>

<template>
  <div class="session-tools">
    <header class="tools-header">
      <div>
        <span>At the table</span>
        <h2>Trackers &amp; reminders</h2>
      </div>
      <p>Create and maintain the information that stays visible during play.</p>
    </header>

    <div class="tools-grid">
      <section class="tool-section clocks-section">
        <header>
          <div class="tool-icon"><Clock3 :size="15" /></div>
          <div>
            <h3>Countdowns</h3>
            <p>Track time, progress, or consequences.</p>
          </div>
          <span class="section-count">{{ state.countdowns.length }}</span>
        </header>

        <div class="section-content">
          <div v-for="countdown in state.countdowns" :key="countdown.id" class="countdown-row">
            <div class="countdown-main">
              <strong>{{ countdown.label }}</strong>
              <span>{{ countdown.type }} · {{ countdown.scope }}</span>
            </div>
            <div class="countdown-track" :aria-label="`${countdown.current} of ${countdown.max} ticks remain`">
              <span
                v-for="tick in countdown.max"
                :key="tick"
                :class="{ spent: tick > countdown.current }"
              />
            </div>
            <span class="countdown-value">{{ countdown.current }}</span>
            <input
              v-if="countdown.type === 'dynamic'"
              v-model.number="dynamicTicks[countdown.id]"
              class="micro-input"
              type="number"
              min="1"
              aria-label="Tick amount"
            />
            <button title="Tick down" @click="emit('action', 'countdown-tick', { countdownId: countdown.id, amount: dynamicTicks[countdown.id] || 1 })">−{{ dynamicTicks[countdown.id] || 1 }}</button>
            <button :title="`Table: ${countdown.tableVisibility}`" @click="emit('action', 'countdown-visibility', { countdownId: countdown.id, tableVisibility: TABLE_VISIBILITIES[(TABLE_VISIBILITIES.indexOf(countdown.tableVisibility) + 1) % TABLE_VISIBILITIES.length] })">
              <component :is="{ hidden: EyeOff, mystery: HelpCircle, shown: Eye }[countdown.tableVisibility]" :size="11" />
            </button>
            <button title="Reset" @click="emit('action', 'countdown-reset', { countdownId: countdown.id })"><RotateCcw :size="11" /></button>
            <button title="Delete" @click="emit('action', 'countdown-delete', { countdownId: countdown.id })"><Trash2 :size="11" /></button>
          </div>
          <p v-if="!state.countdowns.length" class="empty">No clocks running.</p>
        </div>

        <div class="create-block">
          <input v-model="countdownLabel" placeholder="Name the pressure" @keydown.enter="createCountdown" />
          <div class="form-line">
            <select v-model="countdownType" aria-label="Countdown type">
              <option v-for="type in ['standard', 'dynamic', 'long-term', 'looping', 'increasing', 'decreasing']" :key="type">{{ type }}</option>
            </select>
            <select v-model="countdownScope" aria-label="Countdown scope">
              <option value="session">session</option>
              <option value="scene">scene</option>
              <option value="campaign">campaign</option>
            </select>
            <label class="tick-input"><span>Starts at</span><input v-model.number="countdownMax" type="number" min="1" /></label>
          </div>
          <div class="form-actions">
            <label class="check-label"><input v-model="countdownFollowUp" type="checkbox" /> Add to recap when it expires</label>
            <button class="primary-action" @click="createCountdown"><Plus :size="12" /> Start clock</button>
          </div>
        </div>
      </section>

      <section class="tool-section">
        <header>
          <div class="tool-icon"><Pin :size="15" /></div>
          <div>
            <h3>Pinned</h3>
            <p>Keep reminders visible during play.</p>
          </div>
          <span class="section-count">{{ state.watchItems.length }}</span>
        </header>

        <div class="section-content">
          <div v-for="item in state.watchItems" :key="item.id" class="watch-row">
            <span class="kind">{{ item.kind }}</span>
            <span>{{ item.label }}</span>
            <button title="Clear pin" @click="emit('action', 'watch-resolve', { watchItemId: item.id })"><Check :size="11" /></button>
          </div>
          <p v-if="!state.watchItems.length" class="empty">Nothing pinned.</p>
        </div>

        <div class="create-block pin-form">
          <div class="form-line">
            <select v-model="watchKind">
              <option value="reminder">reminder</option>
              <option value="entity">entity</option>
              <option value="thread">thread</option>
            </select>
            <select v-if="watchKind === 'thread'" v-model.number="watchThreadId">
              <option :value="null">Choose thread</option>
              <option v-for="thread in threads" :key="thread.id" :value="thread.id">{{ thread.title }}</option>
            </select>
            <input v-else v-model="watchLabel" :placeholder="watchKind === 'entity' ? 'Entity name' : 'Reminder for later'" @keydown.enter="createWatch" />
          </div>
          <button class="primary-action" @click="createWatch"><Pin :size="12" /> Pin</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.session-tools { padding: 22px 24px 32px; }
.tools-header {
  display: flex; justify-content: space-between; align-items: flex-end; gap: 24px;
  padding-bottom: 14px; border-bottom: 1px solid var(--accent-border);
}
.tools-header span {
  color: var(--accent); font-size: 8px; text-transform: uppercase; letter-spacing: 1.7px;
}
.tools-header h2 {
  margin: 2px 0 0; font-family: var(--font-display); font-size: 24px; font-weight: 400; color: var(--text-primary);
}
.tools-header p { max-width: 280px; margin: 0; color: var(--text-muted); font-size: 11px; text-align: right; }
.tools-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 18px; align-items: start; padding-top: 18px;
}
.tool-section {
  display: flex; flex-direction: column; min-height: 260px;
  border-top: 2px solid var(--border-hover); background: rgba(17, 28, 40, .42);
}
.tool-section > header {
  display: grid; grid-template-columns: auto 1fr auto; gap: 9px; align-items: center;
  padding: 12px 14px; border-bottom: 1px solid var(--border);
}
.tool-icon {
  width: 28px; height: 28px; display: grid; place-items: center;
  color: var(--accent); border: 1px solid var(--accent-border); border-radius: 50%;
}
.tool-section h3 { margin: 0; color: var(--text-primary); font-family: var(--font-display); font-size: 17px; font-weight: 400; }
.tool-section header p { margin: 1px 0 0; color: var(--text-muted); font-size: 9px; }
.section-count {
  min-width: 22px; height: 22px; display: grid; place-items: center;
  color: var(--text-secondary); border: 1px solid var(--border); border-radius: 50%; font-size: 9px;
}
.section-content { display: flex; flex-direction: column; gap: 5px; min-height: 72px; padding: 10px 14px; }
.empty { margin: auto 0; color: var(--text-muted); font-size: 10px; }
.countdown-row, .watch-row { display: flex; align-items: center; gap: 6px; min-height: 34px; }
.countdown-main { min-width: 0; flex: 1; display: flex; flex-direction: column; }
.countdown-main strong { color: var(--text-primary); font-size: 11px; font-weight: 500; }
.countdown-main span { color: var(--text-muted); font-size: 8px; }
.countdown-track { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 3px; max-width: 72px; }
.countdown-track span { width: 7px; height: 7px; border: 1px solid var(--purple); border-radius: 50%; background: var(--purple); }
.countdown-track span.spent { background: transparent; opacity: .4; }
.countdown-value { min-width: 16px; color: var(--purple); font-family: var(--font-display); font-size: 14px; text-align: center; }
.micro-input { width: 38px !important; }
.watch-row { padding: 4px 0; border-bottom: 1px solid rgba(30, 48, 64, .55); color: var(--text-secondary); font-size: 11px; }
.watch-row > span:nth-child(2) { flex: 1; }
.kind { color: var(--accent); font-size: 8px; text-transform: uppercase; letter-spacing: .8px; }
.countdown-row button, .watch-row button {
  padding: 4px 7px; border: 1px solid var(--border); background: none;
  border-radius: var(--radius-sm); color: var(--text-muted); font-size: 10px;
}
.create-block {
  display: flex; flex-direction: column; gap: 7px; margin-top: auto;
  padding: 12px 14px 14px; border-top: 1px solid var(--border);
}
.form-line, .form-actions { display: flex; align-items: center; gap: 6px; }
.form-actions { justify-content: space-between; }
.create-block input, .create-block select {
  min-width: 0; flex: 1; padding: 7px 8px; border: 1px solid var(--border);
  border-radius: var(--radius-sm); background: var(--bg-tertiary); color: var(--text-primary); font-size: 10px;
}
.form-line select { flex: 0 1 110px; }
.tick-input { display: flex; align-items: center; gap: 5px; color: var(--text-muted); font-size: 8px; white-space: nowrap; }
.tick-input input { width: 42px; flex: none; }
.check-label, .countdown-checks label { color: var(--text-muted); font-size: 9px; }
.primary-action {
  align-self: flex-end; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  padding: 6px 10px; border: 1px solid var(--accent-border); border-radius: var(--radius-sm);
  background: var(--accent-bg); color: var(--accent); font-size: 10px;
}
.pin-form .primary-action { width: 100%; }
@media (max-width: 760px) {
  .session-tools { padding: 16px; }
  .tools-header { align-items: flex-start; flex-direction: column; gap: 4px; }
  .tools-header p { text-align: left; }
}
</style>
