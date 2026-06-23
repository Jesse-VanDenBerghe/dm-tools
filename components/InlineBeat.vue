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
          class="outcome-btn"
          @click.stop="selectOutcome(outcome.id)"
        >
          {{ outcome.description }}
        </button>
        <div class="outcome-custom">
          <input
            v-model="customOutcome"
            class="custom-input"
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
.inline-beat {
  border-left: 2px solid var(--accent);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--accent-bg);
  margin: 6px 0;
}
.inline-beat.used {
  opacity: 0.6;
  border-left-color: var(--green);
  background: rgba(80, 138, 112, 0.08);
}

.beat-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  cursor: pointer;
  transition: background var(--transition-fast);
}
.beat-row:hover { background: rgba(208, 152, 92, 0.08); }
.inline-beat.used .beat-row:hover { background: rgba(80, 138, 112, 0.06); }

.beat-check { display: flex; align-items: center; flex-shrink: 0; }
.beat-check-icon { color: var(--green); }
.beat-check-empty {
  width: 14px;
  height: 14px;
  border: 1.5px solid var(--text-muted);
  border-radius: 3px;
}

.beat-desc { flex: 1; font-size: 13px; color: var(--text-primary); }
.beat-struck { text-decoration: line-through; color: var(--text-muted); }

.beat-expand { color: var(--text-muted); flex-shrink: 0; }

.beat-resolved-outcome {
  padding: 0 12px 8px 34px;
  font-size: 12px;
  color: var(--green);
}

.beat-outcomes {
  padding: 0 12px 10px 34px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.outcome-btn {
  text-align: left;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  font-size: 12px;
  padding: 6px 10px;
  cursor: pointer;
  transition: border-color var(--transition-fast), color var(--transition-fast);
}
.outcome-btn:hover { border-color: var(--accent); color: var(--text-primary); }

.outcome-custom { margin-top: 2px; }
.custom-input {
  width: 100%;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12px;
  padding: 6px 10px;
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
}
.custom-input:focus { border-color: var(--accent); }

.fade-enter-active, .fade-leave-active { transition: opacity 0.15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
