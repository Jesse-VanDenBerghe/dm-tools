<script setup lang="ts">
defineProps<{
  visible: boolean
  summary: {
    playerRecapSnippet: string
    timelineEventCount: number
    newThreads: number
    developmentsAdded: number
    threadsConcluded: number
    proposalsApplied: number
  }
}>()

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="finish-backdrop" @click.self="emit('cancel')">
      <div class="finish-dialog">
        <h3 class="finish-title">Finish Session</h3>
        <p class="finish-subtitle">This will save the session record to the vault and archive the session.</p>

        <div class="finish-summary">
          <div class="finish-row">
            <span class="finish-label">Player Recap</span>
            <span class="finish-value">{{ summary.playerRecapSnippet || 'Not written' }}</span>
          </div>
          <div class="finish-row">
            <span class="finish-label">Timeline Events</span>
            <span class="finish-value">{{ summary.timelineEventCount }} events</span>
          </div>
          <div class="finish-row">
            <span class="finish-label">Threads</span>
            <span class="finish-value">
              {{ summary.newThreads }} new,
              {{ summary.developmentsAdded }} developments,
              {{ summary.threadsConcluded }} concluded
            </span>
          </div>
          <div class="finish-row">
            <span class="finish-label">Entity Updates</span>
            <span class="finish-value">{{ summary.proposalsApplied }} applied</span>
          </div>
        </div>

        <div class="finish-actions">
          <button class="finish-btn cancel" @click="emit('cancel')">Cancel</button>
          <button class="finish-btn confirm" @click="emit('confirm')">Finish Session</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.finish-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
}

.finish-dialog {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 24px;
  width: 420px;
  box-shadow: var(--shadow-lg);
}

.finish-title {
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 400;
  color: var(--text-primary);
  margin: 0 0 4px;
}

.finish-subtitle {
  font-size: 12px;
  color: var(--text-muted);
  margin: 0 0 16px;
}

.finish-summary {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 20px;
}

.finish-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  font-size: 12px;
}

.finish-label {
  color: var(--text-secondary);
  flex-shrink: 0;
}

.finish-value {
  color: var(--text-primary);
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 240px;
}

.finish-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.finish-btn {
  padding: 6px 16px;
  border-radius: var(--radius-md);
  border: none;
  cursor: pointer;
  font-size: 12px;
  font-family: inherit;
  transition: all var(--transition-fast);
}

.finish-btn.cancel {
  background: none;
  color: var(--text-muted);
}

.finish-btn.cancel:hover {
  color: var(--text-secondary);
}

.finish-btn.confirm {
  background: rgba(80, 138, 112, 0.15);
  color: var(--green);
  border: 1px solid rgba(80, 138, 112, 0.3);
}

.finish-btn.confirm:hover {
  background: rgba(80, 138, 112, 0.25);
  border-color: rgba(80, 138, 112, 0.5);
}
</style>
