<script setup lang="ts">
import { Play, Square, Swords, CheckCircle, MessageSquare, Zap, Clock, Trash2, Flag, Check, Gauge, HeartPulse } from '@lucide/vue'
import type { TimelineEvent } from '~/server/utils/db'
import { QUICK_NOTE_KINDS, type FollowUp, type QuickNoteKind } from '~/types/daggerheart'

const props = defineProps<{
  events: TimelineEvent[]
  followUps?: FollowUp[]
  collapsed?: boolean
}>()

const emit = defineEmits<{
  'add-note': [input: { content: string; noteKind: QuickNoteKind; followUp: boolean; entities: Array<{ entityType: string; entitySlug: string }> }]
  'delete-event': [eventId: number]
  'resolve-follow-up': [followUpId: number]
  'inspect-attack': [attackId: number]
  'inspect-action': [actionId: number]
  toggle: []
}>()

const noteInput = ref('')
const inputRef = ref<HTMLInputElement | null>(null)
const noteKind = ref<QuickNoteKind>('note')
const followUp = ref(false)
const pickerVisible = ref(false)
const linkedEntities = ref<Array<{ entityType: string; entitySlug: string; name: string }>>([])
const timelineEnd = ref<HTMLElement | null>(null)
const confirmingDelete = ref<number | null>(null)

function requestDelete(eventId: number) {
  confirmingDelete.value = eventId
}

function confirmDelete() {
  if (confirmingDelete.value !== null) {
    emit('delete-event', confirmingDelete.value)
    confirmingDelete.value = null
  }
}

function cancelDelete() {
  confirmingDelete.value = null
}

const EVENT_STYLES: Record<string, { icon: unknown; colorClass: string }> = {
  scene_activated: { icon: Play, colorClass: 'event-scene-active' },
  scene_closed: { icon: Square, colorClass: 'event-scene-closed' },
  entity_action: { icon: Zap, colorClass: 'event-entity' },
  beat: { icon: Zap, colorClass: 'event-beat' },
  beat_outcome: { icon: Zap, colorClass: 'event-beat' },
  free_note: { icon: MessageSquare, colorClass: 'event-note' },
  combat_started: { icon: Swords, colorClass: 'event-combat-start' },
  combat_ended: { icon: CheckCircle, colorClass: 'event-combat-end' },
  combat_attack: { icon: Swords, colorClass: 'event-attack' },
  combat_action: { icon: Zap, colorClass: 'event-attack' },
  combatant_down: { icon: Swords, colorClass: 'event-combat-down' },
  combatant_changed: { icon: HeartPulse, colorClass: 'event-mechanical' },
  condition_changed: { icon: HeartPulse, colorClass: 'event-mechanical' },
  fear_changed: { icon: Gauge, colorClass: 'event-fear' },
  countdown_tick: { icon: Clock, colorClass: 'event-countdown' },
  countdown_completed: { icon: CheckCircle, colorClass: 'event-combat-end' },
  rest: { icon: HeartPulse, colorClass: 'event-mechanical' },
  gm_move: { icon: Zap, colorClass: 'event-beat' },
  death_move: { icon: Swords, colorClass: 'event-combat-down' },
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr + 'Z')
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function getStyle(eventType: string) {
  return EVENT_STYLES[eventType] ?? { icon: MessageSquare, colorClass: 'event-default' }
}

function attackId(event: TimelineEvent): number | null {
  const id = event.metadata?.attackId
  return event.eventType === 'combat_attack' && typeof id === 'number' && Number.isInteger(id) ? id : null
}

function actionId(event: TimelineEvent): number | null {
  const id = event.metadata?.actionId
  return event.eventType === 'combat_action' && typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null
}

function submitNote() {
  const content = noteInput.value.trim()
  if (!content) return
  emit('add-note', {
    content,
    noteKind: noteKind.value,
    followUp: followUp.value,
    entities: linkedEntities.value
      .filter(e => content.includes(`@${e.name}`))
      .map(({ entityType, entitySlug }) => ({ entityType, entitySlug })),
  })
  noteInput.value = ''
  noteKind.value = 'note'
  followUp.value = false
  linkedEntities.value = []
}

let insertAt = 0

function openPicker(at?: number) {
  insertAt = at ?? inputRef.value?.selectionStart ?? noteInput.value.length
  pickerVisible.value = true
}

function closePicker() {
  pickerVisible.value = false
  nextTick(() => inputRef.value?.focus())
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    submitNote()
  } else if (event.key === '@') {
    event.preventDefault()
    openPicker()
  }
}

function selectEntity(entity: { entityType: string; entitySlug: string; name: string }) {
  const text = `@${entity.name} `
  noteInput.value = noteInput.value.slice(0, insertAt) + text + noteInput.value.slice(insertAt)
  if (!linkedEntities.value.some(e => e.entityType === entity.entityType && e.entitySlug === entity.entitySlug)) {
    linkedEntities.value.push(entity)
  }
  pickerVisible.value = false
  nextTick(() => {
    const el = inputRef.value
    el?.focus()
    el?.setSelectionRange(insertAt + text.length, insertAt + text.length)
  })
}

function eventFollowUp(event: TimelineEvent): FollowUp | undefined {
  return props.followUps?.find(f => f.id === event.followUpId)
}

watch(() => props.events.length, () => {
  nextTick(() => timelineEnd.value?.scrollIntoView({ behavior: 'smooth' }))
})

onMounted(() => {
  nextTick(() => timelineEnd.value?.scrollIntoView())
})
</script>

<template>
  <div class="timeline-container" :class="{ 'is-collapsed': collapsed }">
    <button class="timeline-header" :aria-expanded="!collapsed" aria-controls="run-timeline-events" @click="emit('toggle')">
      <Clock :size="14" />
      <span>Timeline</span>
      <span class="event-count">{{ events.length }}</span>
      <span class="timeline-toggle">{{ collapsed ? 'Show' : 'Hide' }}</span>
    </button>

    <div v-if="!collapsed" id="run-timeline-events" class="timeline-list">
      <div v-if="events.length === 0" class="timeline-empty">
        No events yet. Activate a scene or add a note to start.
      </div>
      <div
        v-for="event in events"
        :key="event.id"
        class="timeline-event"
        :class="[getStyle(event.eventType).colorClass, { 'has-follow-up': event.followUpId }]"
      >
        <span class="event-time">{{ formatTime(event.createdAt) }}</span>
        <component :is="getStyle(event.eventType).icon" :size="13" class="event-icon" />
        <span class="event-content">
          <span v-if="event.noteKind && event.noteKind !== 'note'" class="kind-label ui-label ui-label-accent">{{ event.noteKind }}</span>
          <button v-if="attackId(event) !== null" class="attack-link" @click="emit('inspect-attack', attackId(event)!)">{{ event.content }}<span>View attack</span></button>
          <button v-else-if="actionId(event) !== null" class="attack-link" @click="emit('inspect-action', actionId(event)!)">{{ event.content }}<span>View action</span></button>
          <template v-else>{{ event.content }}</template>
          <span v-if="event.sceneSlug" class="scene-context">{{ event.sceneSlug }}</span>
        </span>
        <button
          v-if="eventFollowUp(event)?.status === 'open' || eventFollowUp(event)?.status === 'deferred'"
          class="follow-up-resolve"
          title="Resolve follow-up"
          @click="emit('resolve-follow-up', event.followUpId!)"
        ><Check :size="11" /></button>
        <span v-else-if="event.followUpId" class="follow-up-state ui-label">{{ eventFollowUp(event)?.status ?? 'flagged' }}</span>
        <button class="event-delete" title="Delete entry" @click="requestDelete(event.id)"><Trash2 :size="11" /></button>
      </div>
      <div ref="timelineEnd" />
    </div>

    <!-- Delete confirmation -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="confirmingDelete !== null" class="ui-dialog-backdrop" @click.self="cancelDelete">
          <div class="ui-dialog narrow" role="alertdialog" aria-modal="true" aria-labelledby="delete-event-title">
            <h3 id="delete-event-title" class="ui-dialog-title">Delete this timeline entry?</h3>
            <footer class="ui-dialog-foot">
              <button class="confirm-no ui-text-btn" @click="cancelDelete">Cancel</button>
              <button class="confirm-yes ui-btn-outline" @click="confirmDelete">Delete</button>
            </footer>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- capture is always there; hidden, the timeline packs header + capture into one row -->
    <div class="capture-dock" :class="{ 'has-text': noteInput.trim() || followUp }">
      <div class="capture-meta ui-pills" role="radiogroup" aria-label="Note type">
        <button
          v-for="kind in QUICK_NOTE_KINDS"
          :key="kind"
          type="button"
          class="kind-pill ui-pill"
          role="radio"
          :aria-checked="noteKind === kind"
          :class="{ active: noteKind === kind }"
          @click="noteKind = kind"
        >{{ kind }}</button>
      </div>
      <div class="timeline-input">
        <input
          ref="inputRef"
          v-model="noteInput"
          class="note-input ui-underline-input"
          placeholder="Capture what changed…  @ links an entity"
          @keydown="handleKeydown"
        />
        <button class="note-submit ui-btn-outline" :disabled="!noteInput.trim()" @click="submitNote">Add</button>
      </div>
      <div class="capture-actions">
        <button type="button" class="follow-toggle ui-text-btn" :class="{ active: followUp }" :aria-pressed="followUp" @click="followUp = !followUp">
          <Flag :size="14" /> Follow up
        </button>
      </div>
    </div>

    <EntityPickerPopover
      :visible="pickerVisible"
      @select="selectEntity"
      @close="closePicker"
    />
  </div>
</template>

<style scoped>
.timeline-container {
  display: flex;
  flex-direction: column;
  height: 100%;
}
/* hidden: one row of header, input and actions; the note-type pills only show while capturing */
.timeline-container.is-collapsed { height: auto; flex-direction: row; align-items: center; flex-wrap: wrap; }
.timeline-container.is-collapsed .timeline-header { width: auto; flex-shrink: 0; padding: 14px 20px; }
.timeline-container.is-collapsed .timeline-header::after { display: none; }
.timeline-container.is-collapsed .timeline-toggle { margin-left: 8px; }
.timeline-container.is-collapsed .capture-dock { flex: 1 1 320px; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 10px 24px; padding: 12px 20px 12px 4px; min-width: 0; }
.timeline-container.is-collapsed .capture-dock::before { display: none; }
.timeline-container.is-collapsed .timeline-input { flex: 1 1 240px; align-items: center; gap: 14px; }
/* floats above the row so showing it moves nothing (a moved button would swallow the click) */
.timeline-container.is-collapsed .capture-meta {
  position: absolute; bottom: 100%; left: 0; right: 16px; z-index: 2; padding: 8px 0 6px;
  background: linear-gradient(to top, var(--bg-primary) 70%, transparent);
}
.timeline-container.is-collapsed .capture-dock:not(:focus-within):not(.has-text) .capture-meta { display: none; }
.timeline-toggle { margin-left: auto; font-family: var(--font-body); font-size: 12px; color: var(--text-secondary); }
.attack-link { padding: 0; border: none; background: none; text-align: left; color: var(--text-primary); font: inherit; line-height: 1.5; }
.attack-link > span { display: block; font-size: 12px; color: var(--accent); margin-top: 3px; }
.event-attack .event-icon { color: var(--accent); }

.timeline-header {
  width: 100%; text-align: left; background: none; border: none; border-radius: 0;
  display: flex; align-items: center; gap: 8px; padding: 14px 16px;
  font-family: var(--font-display); font-size: 16px; color: var(--accent); position: relative;
}
.timeline-header::after {
  content: ''; position: absolute; bottom: 0; left: 16px; right: 16px; height: 1px;
  background: linear-gradient(90deg, var(--accent-line-strong), transparent 80%);
}
.event-count { font-size: 12px; color: var(--text-muted); font-family: var(--font-body); }

.timeline-list { flex: 1; overflow-y: auto; padding: 8px 0; }
.timeline-empty { padding: 24px 16px; color: var(--text-muted); font-size: 13px; font-style: italic; text-align: center; }

.timeline-event {
  display: flex; align-items: flex-start; gap: 10px; padding: 8px 16px;
  font-size: 13px; line-height: 1.5; transition: background var(--transition-fast);
}
.timeline-event:hover { background: linear-gradient(90deg, var(--accent-bg), transparent); }
.event-time { color: var(--text-muted); font-size: 11px; min-width: 52px; padding-top: 2px; flex-shrink: 0; font-variant-numeric: tabular-nums; }
.event-icon { flex-shrink: 0; margin-top: 2px; }
.event-content { color: var(--text-secondary); flex: 1; }
.kind-label { color: var(--accent); font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; margin-right: 6px; }
.scene-context { display: block; color: var(--text-muted); font-size: 11px; font-style: normal; }
.timeline-event.has-follow-up { box-shadow: inset 2px 0 var(--accent); }
.follow-up-flag { color: var(--accent); flex-shrink: 0; margin-top: 2px; }
.follow-up-state { color: var(--green); font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; }
.follow-up-resolve {
  width: 20px; height: 20px; padding: 0; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid color-mix(in srgb, var(--green) 40%, transparent); border-radius: 50%; background: none; color: var(--green); cursor: pointer;
}

.event-scene-active .event-icon, .event-scene-active .event-content { color: var(--accent); }
.event-scene-closed .event-icon, .event-scene-closed .event-content { color: var(--text-muted); }
.event-entity .event-content, .event-beat .event-content { color: var(--text-primary); }
.event-note .event-content { color: var(--text-secondary); font-style: italic; }
.event-combat-start .event-icon, .event-combat-start .event-content { color: var(--red); }
.event-combat-end .event-icon, .event-combat-end .event-content { color: var(--green); }
.event-combat-down .event-icon, .event-fear .event-icon { color: var(--red); }
.event-mechanical .event-icon { color: var(--blue); }
.event-countdown .event-icon { color: var(--purple); }

.capture-dock { padding: 12px 16px 14px; display: flex; flex-direction: column; gap: 10px; position: relative; }
.capture-dock::before {
  content: '';
  position: absolute;
  top: 0;
  left: 16px;
  right: 16px;
  height: 1px;
  background: linear-gradient(90deg, var(--accent-line-strong), transparent 80%);
}
.capture-meta { gap: 6px; }
.kind-pill { text-transform: capitalize; }
.timeline-input { display: flex; align-items: flex-end; gap: 10px; }
.note-input { flex: 1; min-width: 0; }
.note-submit { flex-shrink: 0; }
.capture-actions { display: flex; align-items: center; gap: 18px; }
.follow-toggle.active { color: var(--accent); }

.event-delete {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 2px;
  flex-shrink: 0;
  display: inline-flex;
  opacity: 0;
  transition: opacity var(--transition-fast), color var(--transition-fast);
}
.timeline-event:hover .event-delete { opacity: 1; }
.event-delete:hover { color: var(--red); }

.confirm-yes { color: var(--red); border-color: color-mix(in srgb, var(--red) 45%, transparent); }
.confirm-yes:hover:not(:disabled) { color: var(--red); background: var(--red-bg); border-color: color-mix(in srgb, var(--red) 45%, transparent); }

.fade-enter-active, .fade-leave-active { transition: opacity 0.1s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
