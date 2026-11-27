<script setup lang="ts">
import { Check, ChevronDown, ChevronUp } from '@lucide/vue'
import type { SceneBeat, SceneBeatOutcome, SessionBeatUsage } from '~/server/utils/db'

const props = defineProps<{
  beat: SceneBeat
  outcomes: SceneBeatOutcome[]
  used: boolean
  usage?: SessionBeatUsage
}>()

const emit = defineEmits<{
  use: [beatId: number, outcomeId?: number, customOutcome?: string]
  unuse: [beatId: number]
}>()

const expanded = ref(false)
const customOutcome = ref('')

const isOutcomeBeat = computed(() => props.outcomes.length > 0)

const resolvedOutcome = computed(() => {
  if (!props.usage) return null
  if (props.usage.customOutcome) return props.usage.customOutcome
  if (props.usage.outcomeId) {
    const o = props.outcomes.find(o => o.id === props.usage!.outcomeId)
    return o?.description ?? null
  }
  return null
})

function handleSimpleUse() {
  if (props.used) {
    emit('unuse', props.beat.id)
    return
  }
  if (isOutcomeBeat.value) {
    expanded.value = !expanded.value
  } else {
    emit('use', props.beat.id)
  }
}

function selectOutcome(outcomeId: number) {
  emit('use', props.beat.id, outcomeId)
  expanded.value = false
}

function submitCustom() {
  const text = customOutcome.value.trim()
  if (!text) return
  emit('use', props.beat.id, undefined, text)
  expanded.value = false
  customOutcome.value = ''
}
</script>

<template>
  <div class="inline-beat" :class="{ used }">
    <div class="beat-row" @click="handleSimpleUse">
      <span class="beat-check">
        <Check v-if="used" :size="14" class="beat-check-icon" />
        <span v-else class="beat-check-empty" />
      </span>
      <span class="beat-desc" :class="{ 'beat-struck': used }">{{ beat.description }}</span>
      <component
        v-if="isOutcomeBeat && !used"
        :is="expanded ? ChevronUp : ChevronDown"
        :size="14"
        class="beat-expand"
      />
    </div>

    <div v-if="used && resolvedOutcome" class="beat-resolved-outcome">
      {{ resolvedOutcome }}
    </div>

    <Transition name="fade">
      <div v-if="expanded && !used" class="beat-outcomes">
        <button
          v-for="outcome in outcomes"
          :key="outcome.id"
          type="button"
          class="outcome-btn ui-text-btn"
          @click.stop="selectOutcome(outcome.id)"
        >
          {{ outcome.description }}
        </button>
        <div class="outcome-custom">
          <input
            v-model="customOutcome"
            class="custom-input ui-underline-input"
            placeholder="Custom outcome..."
            @click.stop
            @keydown.enter.stop="submitCustom"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.inline-beat { position: relative; }
.inline-beat::after {
  content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 1px; pointer-events: none;
  background: linear-gradient(90deg, var(--accent-line), transparent 80%);
}
.inline-beat.used { opacity: 0.6; }

.beat-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 8px;
  cursor: pointer;
  transition: background var(--transition-fast);
}
.beat-row:hover { background: linear-gradient(90deg, var(--accent-bg), transparent 85%); }

.beat-check { display: flex; align-items: center; flex-shrink: 0; }
.beat-check-icon { color: var(--green); }
.beat-check-empty {
  width: 14px;
  height: 14px;
  border: 1.5px solid var(--accent-line-strong);
  border-radius: 3px;
}

.beat-desc { flex: 1; font-size: 14px; line-height: 1.5; color: var(--text-primary); }
.beat-struck { text-decoration: line-through; color: var(--text-muted); }

.beat-expand { color: var(--accent); flex-shrink: 0; }

.beat-resolved-outcome {
  padding: 0 8px 10px 32px;
  font-size: 13px;
  color: var(--green);
}

.beat-outcomes {
  padding: 0 8px 12px 32px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.outcome-btn { justify-content: flex-start; text-align: left; color: var(--text-secondary); line-height: 1.45; }
.outcome-btn::before { content: '→'; color: var(--accent); margin-right: 6px; }
.outcome-btn:hover { color: var(--accent); }

.outcome-custom { margin-top: 2px; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
