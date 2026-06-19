<script setup lang="ts">
import { X } from '@lucide/vue'
import type { SceneOutcome } from '~/server/utils/db'

const props = defineProps<{
  visible: boolean
  sceneName: string
  outcomes: SceneOutcome[]
}>()

const emit = defineEmits<{
  confirm: [outcome: string]
  cancel: []
}>()

const customOutcome = ref('')

function selectOutcome(outcome: SceneOutcome) {
  emit('confirm', outcome.title)
}

function submitCustom() {
  const text = customOutcome.value.trim()
  if (!text) return
  emit('confirm', text)
  customOutcome.value = ''
}

function close() {
  customOutcome.value = ''
  emit('cancel')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="visible" class="dialog-overlay" @click.self="close">
        <div class="dialog-panel">
          <div class="dialog-header">
            <span class="dialog-title">Close Scene: {{ sceneName }}</span>
            <button class="dialog-close" @click="close"><X :size="16" /></button>
          </div>

          <div class="dialog-body">
            <div v-if="outcomes.length > 0" class="outcomes-section">
              <div class="outcomes-label">Prepared Outcomes</div>
              <button
                v-for="outcome in outcomes"
                :key="outcome.id"
                class="outcome-card"
                @click="selectOutcome(outcome)"
              >
                <span class="outcome-title">{{ outcome.title }}</span>
                <span v-if="outcome.description" class="outcome-desc">{{ outcome.description }}</span>
              </button>
            </div>

            <div class="custom-section">
              <div class="outcomes-label">Custom Outcome</div>
              <textarea
                v-model="customOutcome"
                class="custom-textarea"
                placeholder="What happened?"
                rows="2"
                @keydown.enter.ctrl="submitCustom"
              />
              <button class="custom-submit" :disabled="!customOutcome.trim()" @click="submitCustom">
                Close with Custom Outcome
              </button>
            </div>

            <button class="close-no-outcome" @click="emit('confirm', '')">
              Close without outcome
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.dialog-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.dialog-panel {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  width: 440px;
  max-width: 90vw;
  max-height: 80vh;
  overflow-y: auto;
  box-shadow: var(--shadow-overlay);
}

.dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border);
}

.dialog-title {
  font-family: var(--font-display);
  font-size: 16px;
  color: var(--text-primary);
}

.dialog-close {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px;
  border-radius: var(--radius-sm);
}
.dialog-close:hover { color: var(--text-primary); }

.dialog-body { padding: 16px 20px; display: flex; flex-direction: column; gap: 16px; }

.outcomes-section { display: flex; flex-direction: column; gap: 8px; }

.outcomes-label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--text-muted);
  font-weight: 600;
}

.outcome-card {
  text-align: left;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.outcome-card:hover { border-color: var(--accent); background: var(--accent-bg); }

.outcome-title { font-size: 13px; color: var(--text-primary); font-weight: 500; }
.outcome-desc { font-size: 12px; color: var(--text-muted); }

.custom-section { display: flex; flex-direction: column; gap: 8px; }

.custom-textarea {
  width: 100%;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12px;
  padding: 8px 10px;
  font-family: inherit;
  resize: none;
  outline: none;
  box-sizing: border-box;
}
.custom-textarea:focus { border-color: var(--accent); }

.custom-submit {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 12px;
  padding: 8px 14px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: opacity var(--transition-fast);
}
.custom-submit:disabled { opacity: 0.4; cursor: default; }
.custom-submit:not(:disabled):hover { border-color: var(--accent); }

.close-no-outcome {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 12px;
  padding: 8px;
  cursor: pointer;
  text-align: center;
}
.close-no-outcome:hover { color: var(--text-secondary); }

.fade-enter-active, .fade-leave-active { transition: opacity 0.15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
