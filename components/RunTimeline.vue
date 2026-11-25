<script setup lang="ts">
import { Play, Square, Swords, CheckCircle, MessageSquare, Zap, Clock, Trash2, Flag, Search, Check, Gauge, HeartPulse } from '@lucide/vue'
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
    entities: linkedEntities.value.map(({ entityType, entitySlug }) => ({ entityType, entitySlug })),
  })
  noteInput.value = ''
  noteKind.value = 'note'
  followUp.value = false
  linkedEntities.value = []
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    submitNote()
  } else if (event.key === '@') {
    event.preventDefault()
    pickerVisible.value = true
  }
}

function selectEntity(entity: { entityType: string; entitySlug: string; name: string }) {
  if (!linkedEntities.value.some(e => e.entityType === entity.entityType && e.entitySlug === entity.entitySlug)) {
    linkedEntities.value.push(entity)
  }
  pickerVisible.value = false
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
          <span v-if="event.noteKind && event.noteKind !== 'note'" class="kind-label">{{ event.noteKind }}</span>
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
        <span v-else-if="event.followUpId" class="follow-up-state">{{ eventFollowUp(event)?.status ?? 'flagged' }}</span>
        <button class="event-delete" @click="requestDelete(event.id)"><Trash2 :size="11" /></button>
      </div>
      <div ref="timelineEnd" />
    </div>

    <!-- Delete confirmation -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="confirmingDelete !== null" class="confirm-overlay" @click.self="cancelDelete">
          <div class="confirm-dialog">
            <p class="confirm-msg">Delete this timeline entry?</p>
            <div class="confirm-actions">
              <button class="confirm-yes" @click="confirmDelete">Delete</button>
              <button class="confirm-no" @click="cancelDelete">Cancel</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <div class="capture-dock">
      <div class="capture-meta">
        <select v-model="noteKind" class="kind-select" aria-label="Note type">
          <option v-for="kind in QUICK_NOTE_KINDS" :key="kind" :value="kind">{{ kind }}</option>
        </select>
        <button class="follow-toggle" :class="{ active: followUp }" @click="followUp = !followUp">
          <Flag :size="11" /> Follow up
        </button>
      </div>
      <div v-if="linkedEntities.length" class="capture-entities">
        <button
          v-for="entity in linkedEntities"
          :key="`${entity.entityType}-${entity.entitySlug}`"
          class="capture-entity"
          @click="linkedEntities = linkedEntities.filter(e => e !== entity)"
        >@{{ entity.name }} ×</button>
      </div>
      <div class="timeline-input">
        <button class="capture-toggle" :class="{ active: pickerVisible }" title="Search and link an entity" @click="pickerVisible = true">
          <Search :size="13" :stroke-width="2.25" aria-hidden="true" />
          <span>Link entity</span>
        </button>
        <input
          v-model="noteInput"
          class="note-input"
          placeholder="Capture what changed…  @ links an entity"
          @keydown="handleKeydown"
        />
        <button class="note-submit" :disabled="!noteInput.trim()" @click="submitNote">Add</button>
      </div>
    </div>

    <EntityPickerPopover
      :visible="pickerVisible"
      @select="selectEntity"
      @close="pickerVisible = false"
    />
  </div>
</template>

<style scoped>
.timeline-container {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.timeline-container.is-collapsed { height: auto; display: grid; grid-template-columns: 150px minmax(0, 1fr); }
.timeline-container.is-collapsed .timeline-header { align-self: center; padding: 12px 16px; }
.timeline-container.is-collapsed .capture-dock { border-top: none; }
.timeline-container.is-collapsed .timeline-header::after { display: none; }
.timeline-toggle { margin-left: auto; font-family: var(--font-body); font-size: 11px; color: var(--text-secondary); }
.attack-link { padding: 0; border: none; background: none; text-align: left; color: var(--text-primary); font: inherit; line-height: 1.5; }
.attack-link > span { display: block; font-size: 11px; color: var(--accent); margin-top: 3px; }
.event-attack .event-icon { color: var(--accent); }
@media (max-width: 750px) { .timeline-container.is-collapsed { grid-template-columns: minmax(0, 1fr); } }

.timeline-header {
  width: 100%;
  text-align: left;
  background: none;
  border: none;
  border-radius: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 16px;
  font-family: var(--font-display);
  font-size: 14px;
  color: var(--accent);
  position: relative;
}
.timeline-header::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 16px;
  right: 16px;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.35), transparent 80%);
}
.event-count { font-size: 11px; color: var(--text-muted); font-family: var(--font-body); }

.timeline-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 0;
}

.timeline-empty {
  padding: 24px 16px;
  color: var(--text-muted);
  font-size: 12px;
  font-style: italic;
  text-align: center;
}

.timeline-event {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 16px;
  font-size: 12px;
  line-height: 1.5;
  transition: background var(--transition-fast);
}
.timeline-event:hover { background: rgba(208, 152, 92, 0.04); }

.event-time {
  color: var(--text-muted);
  font-size: 10px;
  min-width: 42px;
  padding-top: 2px;
  flex-shrink: 0;
}

.event-icon { flex-shrink: 0; margin-top: 1px; }
.event-content { color: var(--text-secondary); flex: 1; }
.kind-label {
  color: var(--accent);
  font-size: 8px;
  text-transform: uppercase;
  letter-spacing: 0.7px;
  margin-right: 5px;
}
.scene-context {
  display: block;
  color: var(--text-muted);
  font-size: 9px;
  font-style: normal;
}
.timeline-event.has-follow-up { box-shadow: inset 2px 0 rgba(208, 152, 92, 0.65); }
.follow-up-flag { color: var(--accent); flex-shrink: 0; margin-top: 2px; }
.follow-up-state {
  color: var(--green);
  font-size: 8px;
  text-transform: uppercase;
  letter-spacing: .6px;
}
.follow-up-resolve {
  border: 1px solid rgba(80, 138, 112, 0.35);
  background: none;
  color: var(--green);
  border-radius: 50%;
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.event-scene-active .event-icon, .event-scene-active .event-content { color: var(--accent); }
.event-scene-closed .event-icon { color: var(--text-muted); }
.event-scene-closed .event-content { color: var(--text-muted); }
.event-entity .event-content { color: var(--text-primary); }
.event-beat .event-content { color: var(--text-primary); }
.event-note .event-content { color: var(--text-secondary); font-style: italic; }
.event-combat-start .event-icon, .event-combat-start .event-content { color: var(--red); }
.event-combat-end .event-icon, .event-combat-end .event-content { color: var(--green); }
.event-combat-down .event-icon { color: var(--red); }
.event-mechanical .event-icon { color: var(--blue); }
.event-fear .event-icon { color: var(--red); }
.event-countdown .event-icon { color: var(--purple); }

.capture-dock {
  padding: 8px 12px 10px;
  position: relative;
}
.capture-dock::before {
  content: '';
  position: absolute;
  top: 0;
  left: 16px;
  right: 16px;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.35), transparent 80%);
}
.capture-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-bottom: 6px; }
.kind-select {
  width: auto; min-width: 90px; padding: 3px 24px 3px 7px;
  border-color: var(--accent-border); background: var(--accent-bg);
  color: var(--accent); font-size: 9px; text-transform: capitalize;
}
.follow-toggle {
  display: inline-flex; align-items: center; gap: 4px; padding: 3px 6px;
  border: 1px solid transparent; background: none; color: var(--text-muted); font-size: 9px;
}
.follow-toggle:hover, .follow-toggle.active {
  color: var(--accent); border-color: var(--accent-border); background: var(--accent-bg);
}
.capture-entities { display: flex; flex-wrap: wrap; gap: 4px; padding-bottom: 5px; }
.capture-entity {
  border: none;
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  border-radius: 999px;
  padding: 2px 6px;
  font-size: 9px;
  cursor: pointer;
}
.timeline-input {
  display: flex;
  gap: 5px;
}

.note-input {
  flex: 1;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12px;
  padding: 6px 10px;
  font-family: inherit;
  outline: none;
}
.note-input:focus { border-color: var(--accent); }
.capture-toggle {
  min-width: 82px;
  padding: 0 8px;
  gap: 5px;
  border: 1px solid var(--border);
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.capture-toggle span { font-size: 9px; white-space: nowrap; }
.capture-toggle :deep(svg) { display: block; flex-shrink: 0; }
.capture-toggle:hover, .capture-toggle.active { color: var(--accent); border-color: var(--accent); }

.note-submit {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 11px;
  padding: 6px 10px;
  cursor: pointer;
  transition: color var(--transition-fast);
}
.note-submit:disabled { opacity: 0.4; cursor: default; }
.note-submit:not(:disabled):hover { color: var(--accent); }

.event-delete {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 2px;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity var(--transition-fast), color var(--transition-fast);
}
.timeline-event:hover .event-delete { opacity: 1; }
.event-delete:hover { color: var(--red); }

.confirm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}
.confirm-dialog {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 20px;
  min-width: 240px;
  text-align: center;
}
.confirm-msg {
  font-size: 13px;
  color: var(--text-primary);
  margin: 0 0 16px;
}
.confirm-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
}
.confirm-yes {
  background: none;
  border: none;
  color: var(--red);
  font-size: 12px;
  padding: 6px 14px;
  cursor: pointer;
  transition: opacity var(--transition-fast);
}
.confirm-yes:hover { opacity: 0.7; }
.confirm-no {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 12px;
  padding: 6px 14px;
  cursor: pointer;
}

.fade-enter-active, .fade-leave-active { transition: opacity 0.1s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
