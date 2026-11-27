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
      <span class="ui-label ui-label-accent">At the table</span>
      <h2>Trackers &amp; reminders</h2>
      <p class="ui-help">Create and maintain the information that stays visible during play.</p>
    </header>

    <div class="tools-grid">
      <section class="tool-section clocks-section">
        <h3 class="ui-section-heading">
          <span class="heading-title"><Clock3 :size="16" /> Countdowns</span>
          <span class="section-count ui-section-meta">{{ state.countdowns.length }}</span>
        </h3>
        <p class="ui-help">Track time, progress, or consequences.</p>

        <ul class="section-content ui-list">
          <li v-for="countdown in state.countdowns" :key="countdown.id" class="countdown-row ui-row">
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
            <div class="ui-row-actions">
              <input
                v-if="countdown.type === 'dynamic'"
                v-model.number="dynamicTicks[countdown.id]"
                class="micro-input ui-underline-input"
                type="number"
                min="1"
                aria-label="Tick amount"
              />
              <button class="ui-text-btn tick-btn" title="Tick down" @click="emit('action', 'countdown-tick', { countdownId: countdown.id, amount: dynamicTicks[countdown.id] || 1 })">−{{ dynamicTicks[countdown.id] || 1 }}</button>
              <button class="ui-text-btn" :title="`Table: ${countdown.tableVisibility}`" @click="emit('action', 'countdown-visibility', { countdownId: countdown.id, tableVisibility: TABLE_VISIBILITIES[(TABLE_VISIBILITIES.indexOf(countdown.tableVisibility) + 1) % TABLE_VISIBILITIES.length] })">
                <component :is="{ hidden: EyeOff, mystery: HelpCircle, shown: Eye }[countdown.tableVisibility]" :size="14" />
              </button>
              <button class="ui-text-btn" title="Reset" @click="emit('action', 'countdown-reset', { countdownId: countdown.id })"><RotateCcw :size="14" /></button>
              <button class="ui-text-btn danger" title="Delete" @click="emit('action', 'countdown-delete', { countdownId: countdown.id })"><Trash2 :size="14" /></button>
            </div>
          </li>
          <li v-if="!state.countdowns.length" class="empty ui-muted">No clocks running.</li>
        </ul>

        <div class="create-block">
          <input v-model="countdownLabel" class="ui-underline-input" placeholder="Name the pressure" @keydown.enter="createCountdown" />
          <div class="ui-field">
            <span class="ui-label">Type</span>
            <div class="ui-pills" role="radiogroup" aria-label="Countdown type">
              <button
                v-for="type in ['standard', 'dynamic', 'long-term', 'looping', 'increasing', 'decreasing']"
                :key="type" type="button" class="ui-pill" role="radio"
                :aria-checked="countdownType === type" :class="{ active: countdownType === type }"
                @click="countdownType = type"
              >{{ type }}</button>
            </div>
          </div>
          <div class="ui-field-row">
            <div class="ui-field">
              <span class="ui-label">Scope</span>
              <div class="ui-pills" role="radiogroup" aria-label="Countdown scope">
                <button
                  v-for="scope in ['session', 'scene', 'campaign']"
                  :key="scope" type="button" class="ui-pill" role="radio"
                  :aria-checked="countdownScope === scope" :class="{ active: countdownScope === scope }"
                  @click="countdownScope = scope"
                >{{ scope }}</button>
              </div>
            </div>
            <label class="tick-input ui-field"><span class="ui-label">Starts at</span><input v-model.number="countdownMax" class="ui-underline-input" type="number" min="1" /></label>
          </div>
          <div class="form-actions">
            <label class="check-label"><input v-model="countdownFollowUp" type="checkbox" /> Add to recap when it expires</label>
            <button class="primary-action ui-btn-outline" @click="createCountdown"><Plus :size="14" /> Start clock</button>
          </div>
        </div>
      </section>

      <section class="tool-section">
        <h3 class="ui-section-heading">
          <span class="heading-title"><Pin :size="16" /> Pinned</span>
          <span class="section-count ui-section-meta">{{ state.watchItems.length }}</span>
        </h3>
        <p class="ui-help">Keep reminders visible during play.</p>

        <ul class="section-content ui-list">
          <li v-for="item in state.watchItems" :key="item.id" class="watch-row ui-row">
            <span class="kind ui-label ui-label-accent">{{ item.kind }}</span>
            <span class="watch-label">{{ item.label }}</span>
            <div class="ui-row-actions">
              <button class="ui-text-btn" title="Clear pin" @click="emit('action', 'watch-resolve', { watchItemId: item.id })"><Check :size="14" /></button>
            </div>
          </li>
          <li v-if="!state.watchItems.length" class="empty ui-muted">Nothing pinned.</li>
        </ul>

        <div class="create-block pin-form">
          <div class="ui-pills" role="radiogroup" aria-label="Pin kind">
            <button
              v-for="kind in ['reminder', 'entity', 'thread']"
              :key="kind" type="button" class="ui-pill" role="radio"
              :aria-checked="watchKind === kind" :class="{ active: watchKind === kind }"
              @click="watchKind = kind"
            >{{ kind }}</button>
          </div>
          <div class="ui-field-row">
            <select v-if="watchKind === 'thread'" v-model.number="watchThreadId" class="ui-underline-input" aria-label="Thread">
              <option :value="null">Choose thread</option>
              <option v-for="thread in threads" :key="thread.id" :value="thread.id">{{ thread.title }}</option>
            </select>
            <input v-else v-model="watchLabel" class="ui-underline-input" :placeholder="watchKind === 'entity' ? 'Entity name' : 'Reminder for later'" @keydown.enter="createWatch" />
            <button class="primary-action ui-btn-outline" @click="createWatch"><Pin :size="14" /> Pin</button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.session-tools { padding: 22px 24px 32px; }
.tools-header { display: flex; flex-direction: column; gap: 4px; }
.tools-header h2 { margin: 0; font-family: var(--font-display); font-size: 26px; font-weight: 400; color: var(--text-primary); }
.tools-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 40px; align-items: start; padding-top: 4px;
}
.tool-section { display: flex; flex-direction: column; min-width: 0; }
.tool-section > .ui-help { margin: -6px 0 6px; }
.heading-title { display: inline-flex; align-items: center; gap: 8px; }
.empty { padding: 14px 8px; }
.countdown-row, .watch-row { padding: 10px 8px; gap: 10px; }
.countdown-main { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 2px; }
.countdown-main strong { color: var(--text-primary); font-size: 14px; font-weight: 500; }
.countdown-main span { color: var(--text-muted); font-size: 12px; }
.countdown-track { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 3px; max-width: 80px; }
.countdown-track span { width: 8px; height: 8px; border: 1px solid var(--purple); border-radius: 50%; background: var(--purple); }
.countdown-track span.spent { background: transparent; opacity: .4; }
.countdown-value { min-width: 18px; color: var(--purple); font-family: var(--font-display); font-size: 17px; text-align: center; }
.ui-row-actions { gap: 12px; }
.tick-btn { color: var(--accent); font-variant-numeric: tabular-nums; }
.micro-input { width: 40px; }
.watch-label { flex: 1; min-width: 0; color: var(--text-secondary); font-size: 14px; }
.create-block { display: flex; flex-direction: column; gap: 14px; margin-top: 18px; }
.tick-input { flex: 0 0 80px !important; }
.form-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.check-label { display: inline-flex; align-items: center; gap: 6px; color: var(--text-secondary); font-size: 13px; }
.primary-action { flex-shrink: 0; }
@media (max-width: 760px) {
  .session-tools { padding: 16px; }
}
</style>
