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
      <div v-if="visible" class="ui-dialog-backdrop" @click.self="close">
        <div class="ui-dialog narrow">
          <div class="ui-dialog-head">
            <div>
              <span class="ui-label ui-label-accent">Close scene</span>
              <h2 class="ui-dialog-title">{{ sceneName }}</h2>
            </div>
            <button class="ui-dialog-close" aria-label="Cancel closing scene" @click="close"><X :size="16" /></button>
          </div>

          <div v-if="outcomes.length > 0" class="outcomes-section">
            <div class="ui-label">Prepared outcomes</div>
            <button
              v-for="outcome in outcomes"
              :key="outcome.id"
              class="ui-row ui-dialog-choice outcome-card"
              @click="selectOutcome(outcome)"
            >
              <span class="ui-row-title">{{ outcome.title }}</span>
              <span v-if="outcome.description" class="ui-row-meta">{{ outcome.description }}</span>
            </button>
          </div>

          <div class="ui-field custom-section">
            <span class="ui-label">Custom outcome</span>
            <textarea
              v-model="customOutcome"
              class="ui-writing custom-textarea"
              placeholder="What happened?"
              rows="2"
              @keydown.enter.ctrl="submitCustom"
            />
          </div>

          <footer class="ui-dialog-foot">
            <button class="ui-text-btn close-no-outcome" @click="emit('confirm', '')">
              Close without outcome
            </button>
            <button class="ui-btn-outline custom-submit" :disabled="!customOutcome.trim()" @click="submitCustom">
              Close with Custom Outcome
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.outcomes-section { display: flex; flex-direction: column; margin-bottom: 20px; }
.outcomes-section > .ui-label { margin-bottom: 4px; }
.outcome-card { flex-direction: column; align-items: flex-start; gap: 3px; padding: 12px 8px; }
.custom-textarea { min-height: 72px; }
.fade-enter-active, .fade-leave-active { transition: opacity 0.15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
