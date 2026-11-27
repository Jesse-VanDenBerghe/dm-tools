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
    <div v-if="visible" class="ui-dialog-backdrop" @click.self="emit('cancel')">
      <div class="ui-dialog narrow" role="dialog" aria-modal="true" aria-labelledby="finish-title">
        <header class="ui-dialog-head">
          <div>
            <span class="ui-label ui-label-accent">Recap</span>
            <h3 id="finish-title" class="ui-dialog-title">Finish session</h3>
          </div>
        </header>
        <p class="ui-help">This saves the session record to the vault and archives the session.</p>

        <dl class="finish-facts">
          <dt class="ui-label">Player recap</dt>
          <dd class="recap-snippet">{{ summary.playerRecapSnippet || 'Not written' }}</dd>
          <dt class="ui-label">Timeline</dt>
          <dd>{{ summary.timelineEventCount }} events</dd>
          <dt class="ui-label">Threads</dt>
          <dd>{{ summary.newThreads }} new · {{ summary.developmentsAdded }} developments · {{ summary.threadsConcluded }} concluded</dd>
          <dt class="ui-label">Entity updates</dt>
          <dd>{{ summary.proposalsApplied }} applied</dd>
        </dl>

        <footer class="ui-dialog-foot">
          <button type="button" class="ui-text-btn" @click="emit('cancel')">Cancel</button>
          <button type="button" class="ui-btn-outline confirm" @click="emit('confirm')">Finish session</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* dialog look from .ui-dialog (assets/css/ui.css); here only the facts grid */
.finish-facts { display: grid; grid-template-columns: auto 1fr; gap: 10px 18px; align-items: baseline; margin: 16px 0 0; }
.finish-facts dd { margin: 0; font-size: 13px; color: var(--text-primary); }
.recap-snippet { font-family: var(--font-display); font-style: italic; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
.confirm { color: var(--green); border-color: color-mix(in srgb, var(--green) 45%, transparent); }
</style>
