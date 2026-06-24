<script setup lang="ts">
import { Sparkles, ChevronDown, ChevronRight, WandSparkles, Loader2 } from '@lucide/vue'

const props = defineProps<{ sessionId: number }>()

const {
  playerRecap, stateSnapshot, title,
  isGenerating, isSuggestingTitle,
  load, save, saveTitle, suggestTitle, generateAll, refineSection,
} = useRecapSummary(props.sessionId)

const { events, refresh: refreshTimeline } = useRecapTimeline(props.sessionId)

onMounted(async () => {
  await Promise.all([load(), refreshTimeline()])
})

const timelineExpanded = ref(false)
const activeEvents = computed(() => events.value.filter(e => !e.deleted))

function formatTime(dateStr: string): string {
  const d = new Date(dateStr + 'Z')
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

const refineOpen = ref<'playerRecap' | 'stateSnapshot' | null>(null)
const refineInstruction = ref('')

function openRefine(section: 'playerRecap' | 'stateSnapshot') {
  refineOpen.value = section
  refineInstruction.value = ''
}

function closeRefine() {
  refineOpen.value = null
  refineInstruction.value = ''
}

async function submitRefine(section: 'playerRecap' | 'stateSnapshot') {
  const instruction = refineInstruction.value.trim()
  if (!instruction) return
  await refineSection(section, instruction)
  closeRefine()
}

function onRefineKeydown(e: KeyboardEvent, section: 'playerRecap' | 'stateSnapshot') {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    submitRefine(section)
  } else if (e.key === 'Escape') {
    closeRefine()
  }
}
</script>

<template>
  <div class="summary-step">
    <!-- Collapsible timeline reference -->
    <div class="timeline-reference">
      <button class="timeline-toggle" @click="timelineExpanded = !timelineExpanded">
        <component :is="timelineExpanded ? ChevronDown : ChevronRight" :size="13" />
        <span>Cleaned Timeline Reference</span>
        <span class="event-count">{{ activeEvents.length }} events</span>
      </button>
      <div v-if="timelineExpanded" class="timeline-events">
        <div v-if="activeEvents.length === 0" class="timeline-empty">
          No timeline events.
        </div>
        <div v-for="ev in activeEvents" :key="ev.id" class="tl-row">
          <span class="tl-time">{{ formatTime(ev.createdAt) }}</span>
          <span class="tl-content">{{ ev.editedContent ?? ev.content }}</span>
        </div>
      </div>
    </div>

    <!-- Session title -->
    <div class="title-section">
      <div class="section-header">
        <span class="section-title">Session Title</span>
        <span class="section-badge title-badge">names the vault file on finish</span>
        <button
          class="refine-trigger"
          :disabled="isGenerating || isSuggestingTitle"
          @click="suggestTitle()"
        >
          <Loader2 v-if="isSuggestingTitle" :size="12" class="spin" />
          <Sparkles v-else :size="12" />
          {{ isSuggestingTitle ? 'Suggesting...' : 'Suggest' }}
        </button>
      </div>
      <input
        v-model="title"
        class="title-input"
        placeholder="e.g. The Siege of Emberfall (optional)"
        :disabled="isGenerating || isSuggestingTitle"
        @blur="saveTitle()"
      />
    </div>

    <!-- Generate all button -->
    <div class="generate-bar">
      <button
        class="generate-btn"
        :disabled="isGenerating"
        @click="generateAll()"
      >
        <Loader2 v-if="isGenerating" :size="14" class="spin" />
        <Sparkles v-else :size="14" />
        {{ isGenerating ? 'Generating...' : 'Generate with Quill' }}
      </button>
      <span class="generate-hint">Drafts both sections from the timeline</span>
    </div>

    <!-- Player Recap section -->
    <div class="summary-section">
      <div class="section-header">
        <span class="section-title">Player Recap</span>
        <span class="section-badge player-badge">player-facing</span>
        <button
          class="refine-trigger"
          :disabled="isGenerating"
          @click="openRefine('playerRecap')"
        >
          <WandSparkles :size="12" />
          Refine
        </button>
      </div>
      <textarea
        v-model="playerRecap"
        class="summary-textarea"
        placeholder="Write a player-facing recap of this session..."
        rows="8"
        :disabled="isGenerating"
        @blur="save()"
      />
      <div v-if="refineOpen === 'playerRecap'" class="refine-panel">
        <input
          v-model="refineInstruction"
          class="refine-input"
          placeholder="Instruction, e.g. 'make it shorter and punchier'"
          :disabled="isGenerating"
          @keydown="onRefineKeydown($event, 'playerRecap')"
          autofocus
        />
        <div class="refine-actions">
          <button
            class="refine-submit"
            :disabled="isGenerating || !refineInstruction.trim()"
            @click="submitRefine('playerRecap')"
          >
            <Loader2 v-if="isGenerating" :size="12" class="spin" />
            <WandSparkles v-else :size="12" />
            {{ isGenerating ? 'Refining...' : 'Refine' }}
          </button>
          <button class="refine-cancel" :disabled="isGenerating" @click="closeRefine">Cancel</button>
        </div>
      </div>
    </div>

    <!-- State Snapshot section -->
    <div class="summary-section">
      <div class="section-header">
        <span class="section-title">State Snapshot</span>
        <span class="section-badge prep-badge">feeds next prep</span>
        <button
          class="refine-trigger"
          :disabled="isGenerating"
          @click="openRefine('stateSnapshot')"
        >
          <WandSparkles :size="12" />
          Refine
        </button>
      </div>
      <textarea
        v-model="stateSnapshot"
        class="summary-textarea"
        placeholder="Bullet-point world state after this session (NPC changes, items found, threads advanced)..."
        rows="8"
        :disabled="isGenerating"
        @blur="save()"
      />
      <div v-if="refineOpen === 'stateSnapshot'" class="refine-panel">
        <input
          v-model="refineInstruction"
          class="refine-input"
          placeholder="Instruction, e.g. 'add more detail about NPC relationships'"
          :disabled="isGenerating"
          @keydown="onRefineKeydown($event, 'stateSnapshot')"
          autofocus
        />
        <div class="refine-actions">
          <button
            class="refine-submit"
            :disabled="isGenerating || !refineInstruction.trim()"
            @click="submitRefine('stateSnapshot')"
          >
            <Loader2 v-if="isGenerating" :size="12" class="spin" />
            <WandSparkles v-else :size="12" />
            {{ isGenerating ? 'Refining...' : 'Refine' }}
          </button>
          <button class="refine-cancel" :disabled="isGenerating" @click="closeRefine">Cancel</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.summary-step {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* Timeline reference */
.timeline-reference {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.timeline-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  background: none;
  border: none;
  padding: 10px 14px;
  cursor: pointer;
  color: var(--text-secondary);
  font-size: 12px;
  font-family: inherit;
  text-align: left;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.timeline-toggle:hover {
  background: rgba(208, 152, 92, 0.05);
  color: var(--text-primary);
}

.event-count {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-muted);
}

.timeline-events {
  border-top: 1px solid var(--border);
  padding: 8px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 240px;
  overflow-y: auto;
}

.timeline-empty {
  color: var(--text-muted);
  font-size: 12px;
  font-style: italic;
  padding: 8px 0;
}

.tl-row {
  display: flex;
  gap: 10px;
  align-items: baseline;
}

.tl-time {
  font-size: 10px;
  color: var(--text-muted);
  min-width: 42px;
  flex-shrink: 0;
}

.tl-content {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
}

/* Generate bar */
.generate-bar {
  display: flex;
  align-items: center;
  gap: 12px;
}

.generate-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: 1px solid var(--accent);
  color: var(--accent);
  font-size: 12px;
  font-family: inherit;
  padding: 6px 14px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.generate-btn:hover:not(:disabled) {
  background: rgba(208, 152, 92, 0.1);
}

.generate-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.generate-hint {
  font-size: 11px;
  color: var(--text-muted);
}

/* Summary sections */
.summary-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  font-family: var(--font-display);
}

.section-badge {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  padding: 2px 7px;
  border-radius: 10px;
}

.player-badge {
  background: rgba(99, 179, 237, 0.12);
  color: #63b3ed;
}

.prep-badge {
  background: rgba(154, 205, 114, 0.12);
  color: #9acd72;
}

.refine-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 11px;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  margin-left: auto;
  font-family: inherit;
  transition: color var(--transition-fast), background var(--transition-fast);
}

.refine-trigger:hover:not(:disabled) {
  color: var(--accent);
  background: rgba(208, 152, 92, 0.08);
}

.refine-trigger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.summary-textarea {
  width: 100%;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: 13px;
  font-family: inherit;
  line-height: 1.6;
  padding: 12px 14px;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
  transition: border-color var(--transition-fast);
}

.summary-textarea:focus {
  border-color: var(--accent);
}

.summary-textarea:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.summary-textarea::placeholder {
  color: var(--text-muted);
}

/* Refine panel */
.refine-panel {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

.refine-input {
  width: 100%;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--border);
  color: var(--text-primary);
  font-size: 12px;
  font-family: inherit;
  padding: 4px 0 6px;
  outline: none;
  transition: border-color var(--transition-fast);
}

.refine-input:focus {
  border-bottom-color: var(--accent);
}

.refine-input::placeholder {
  color: var(--text-muted);
}

.refine-input:disabled {
  opacity: 0.5;
}

.refine-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.refine-submit {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: 1px solid var(--accent);
  color: var(--accent);
  font-size: 11px;
  font-family: inherit;
  padding: 3px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.refine-submit:hover:not(:disabled) {
  background: rgba(208, 152, 92, 0.1);
}

.refine-submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.refine-cancel {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 11px;
  font-family: inherit;
  cursor: pointer;
  padding: 3px 6px;
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast);
}

.refine-cancel:hover:not(:disabled) {
  color: var(--text-secondary);
}

.refine-cancel:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.title-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.title-badge {
  background: rgba(208, 152, 92, 0.1);
  color: var(--accent);
}

.title-input {
  width: 100%;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: 13px;
  font-family: var(--font-display);
  padding: 8px 12px;
  outline: none;
  transition: border-color var(--transition-fast);
}
.title-input:focus { border-color: var(--accent); }
.title-input:disabled { opacity: 0.6; cursor: not-allowed; }
.title-input::placeholder { color: var(--text-muted); font-style: italic; }

/* Spinner */
.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
