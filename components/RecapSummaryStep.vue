<script setup lang="ts">
import { isStoryEvent } from '~/utils/narrativeTimeline'
import { Sparkles, ChevronDown, ChevronRight, WandSparkles, Loader2 } from '@lucide/vue'

const props = defineProps<{ sessionId: number }>()

const {
  playerRecap, stateSnapshot, title,
  isGenerating, isSuggestingTitle,
  load, save, saveTitle, suggestTitle, generateAll, refineSection,
} = useRecapSummary(props.sessionId)

const { events, eventEntities, refresh: refreshTimeline } = useRecapTimeline(props.sessionId)

onMounted(async () => {
  await Promise.all([load(), refreshTimeline()])
})

const timelineExpanded = ref(false)
// exactly what Quill gets: story events with their linked entities
const activeEvents = computed(() => events.value.filter(isStoryEvent))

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
  <div class="ui-two-col summary-step">
    <div>
      <div class="ui-field">
        <div class="field-head">
          <label for="session-title" class="ui-label">Session title <span class="hint">· names the vault file when you finish</span></label>
          <button class="ui-text-btn small" :disabled="isGenerating || isSuggestingTitle" @click="suggestTitle()">
            <Loader2 v-if="isSuggestingTitle" :size="12" class="spin" />
            <Sparkles v-else :size="12" />
            {{ isSuggestingTitle ? 'Suggesting…' : 'Suggest' }}
          </button>
        </div>
        <input
          id="session-title"
          v-model="title"
          class="ui-underline-input title-input"
          placeholder="e.g. The Siege of Emberfall"
          :disabled="isGenerating || isSuggestingTitle"
          @blur="saveTitle()"
        />
      </div>

      <h2 class="ui-section-heading">
        Player recap
        <span class="heading-tools">
          <span class="ui-section-meta">Read out to the players</span>
          <button class="ui-text-btn small" :disabled="isGenerating" @click="openRefine('playerRecap')"><WandSparkles :size="12" /> Refine</button>
        </span>
      </h2>
      <textarea
        v-model="playerRecap"
        class="ui-writing"
        placeholder="What happened, told to the players…"
        rows="10"
        :disabled="isGenerating"
        @blur="save()"
      />
      <div v-if="refineOpen === 'playerRecap'" class="refine-panel">
        <input
          v-model="refineInstruction"
          class="ui-underline-input"
          placeholder="Instruction, e.g. 'make it shorter and punchier'"
          :disabled="isGenerating"
          @keydown="onRefineKeydown($event, 'playerRecap')"
          autofocus
        />
        <button class="ui-btn-outline" :disabled="isGenerating || !refineInstruction.trim()" @click="submitRefine('playerRecap')">
          <Loader2 v-if="isGenerating" :size="12" class="spin" />
          <WandSparkles v-else :size="12" />
          {{ isGenerating ? 'Refining…' : 'Refine' }}
        </button>
        <button class="ui-text-btn" :disabled="isGenerating" @click="closeRefine">Cancel</button>
      </div>

      <h2 class="ui-section-heading">
        State snapshot
        <span class="heading-tools">
          <span class="ui-section-meta">Feeds the next prep · one "- Label: text" line per fact</span>
          <button class="ui-text-btn small" :disabled="isGenerating" @click="openRefine('stateSnapshot')"><WandSparkles :size="12" /> Refine</button>
        </span>
      </h2>
      <textarea
        v-model="stateSnapshot"
        class="ui-writing snapshot"
        placeholder="- Pink the pony: left behind, condition unknown"
        rows="10"
        :disabled="isGenerating"
        @blur="save()"
      />
      <div v-if="refineOpen === 'stateSnapshot'" class="refine-panel">
        <input
          v-model="refineInstruction"
          class="ui-underline-input"
          placeholder="Instruction, e.g. 'add more detail about NPC relationships'"
          :disabled="isGenerating"
          @keydown="onRefineKeydown($event, 'stateSnapshot')"
          autofocus
        />
        <button class="ui-btn-outline" :disabled="isGenerating || !refineInstruction.trim()" @click="submitRefine('stateSnapshot')">
          <Loader2 v-if="isGenerating" :size="12" class="spin" />
          <WandSparkles v-else :size="12" />
          {{ isGenerating ? 'Refining…' : 'Refine' }}
        </button>
        <button class="ui-text-btn" :disabled="isGenerating" @click="closeRefine">Cancel</button>
      </div>
    </div>

    <aside class="ui-rail">
      <div class="ui-field">
        <div class="ui-label ui-label-accent">Quill</div>
        <button class="ui-btn-outline generate" :disabled="isGenerating" @click="generateAll()">
          <Loader2 v-if="isGenerating" :size="14" class="spin" />
          <Sparkles v-else :size="14" />
          {{ isGenerating ? 'Generating…' : 'Draft both from the timeline' }}
        </button>
        <p class="ui-help">Writes the player recap and the state snapshot from the cleaned timeline, replacing what is there.</p>
      </div>

      <div class="ui-field">
        <button class="ui-label timeline-toggle" :aria-expanded="timelineExpanded" @click="timelineExpanded = !timelineExpanded">
          <component :is="timelineExpanded ? ChevronDown : ChevronRight" :size="11" />
          Cleaned timeline · {{ activeEvents.length }} events
        </button>
        <ol v-if="timelineExpanded" class="timeline-events">
          <li v-if="activeEvents.length === 0" class="ui-help">No timeline events.</li>
          <li v-for="ev in activeEvents" :key="ev.id">
            <span class="tl-time">{{ formatTime(ev.createdAt) }}</span>
            <span>{{ ev.editedContent ?? ev.content }}<span v-for="link in eventEntities[ev.id] ?? []" :key="`${link.entityType}:${link.entitySlug}`" class="ui-chip tl-link">{{ link.entitySlug.replace(/-/g, ' ') }}</span></span>
          </li>
        </ol>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.tl-link { margin-left: 6px; font-size: 10px; color: var(--accent); border-color: var(--accent-border); }
/* summary-only pieces; shared looks live in assets/css/ui.css */
.field-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.hint { text-transform: none; letter-spacing: 0; }
.title-input { font-family: var(--font-display); font-size: 22px; }
.heading-tools { display: inline-flex; align-items: baseline; gap: 16px; }
.ui-text-btn.small { font-size: 12px; font-family: var(--font-body); }
.snapshot { font-family: var(--font-body); font-size: 13px; line-height: 1.7; color: var(--text-secondary); }
.refine-panel { display: flex; align-items: center; gap: 14px; margin-top: 10px; padding-left: 14px; }
.refine-panel .ui-underline-input { flex: 1; }
.generate { align-self: flex-start; }
.timeline-toggle { display: inline-flex; align-items: center; gap: 4px; padding: 0; background: none; border: none; cursor: pointer; text-align: left; }
.timeline-toggle:hover { color: var(--text-secondary); }
.timeline-events { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; max-height: 60vh; overflow-y: auto; }
.timeline-events li { display: flex; gap: 10px; font-size: 12px; line-height: 1.5; color: var(--text-secondary); }
.tl-time { flex-shrink: 0; min-width: 52px; font-size: 10px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
