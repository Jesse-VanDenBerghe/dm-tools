<script setup lang="ts">
import { Play, Square, Swords, CheckCircle, MessageSquare, Zap, Pencil, Trash2, Undo2, Link, X, Plus, GripVertical, HeartPulse, Gauge } from '@lucide/vue'
import type { TimelineEvent, TimelineEventEntity } from '~/server/utils/db'

const props = defineProps<{ sessionId: number }>()

const { events, eventEntities, refresh, addEvent, reorderEvents, editEvent, softDelete, restoreEvent, setEventEntities, editedCount, deletedCount } = useRecapTimeline(props.sessionId)

onMounted(() => refresh())

const newEventContent = ref('')
const addingBelowEventId = ref<number | null>(null)
const addingEvent = ref(false)
const addEventError = ref('')
const draggedEventId = ref<number | null>(null)
const dragOverEventId = ref<number | null>(null)
const dragInsertPosition = ref<'before' | 'after' | null>(null)
const reorderError = ref('')

async function submitNewEvent(insertAfterEventId: number | null = null) {
  const content = newEventContent.value.trim()
  if (!content || addingEvent.value) return

  addingEvent.value = true
  addEventError.value = ''
  try {
    const eventIndex = insertAfterEventId === null ? -1 : events.value.findIndex(event => event.id === insertAfterEventId)
    const insertBeforeEventId = eventIndex >= 0 ? events.value[eventIndex + 1]?.id ?? null : null
    await addEvent(content, insertBeforeEventId)
    newEventContent.value = ''
    addingBelowEventId.value = null
  } catch (error) {
    addEventError.value = error instanceof Error ? error.message : 'Could not add the timeline event.'
  } finally {
    addingEvent.value = false
  }
}

function openAddBelow(eventId: number) {
  addingBelowEventId.value = eventId
  newEventContent.value = ''
  addEventError.value = ''
}

function cancelAddBelow() {
  addingBelowEventId.value = null
  newEventContent.value = ''
  addEventError.value = ''
}

function startDragging(event: TimelineEvent, drag: DragEvent) {
  if (!drag.dataTransfer) return
  draggedEventId.value = event.id
  drag.dataTransfer.effectAllowed = 'move'
  drag.dataTransfer.setData('text/plain', String(event.id))
}

function dragOver(event: TimelineEvent, drag: DragEvent) {
  if (draggedEventId.value === null || draggedEventId.value === event.id) return
  drag.preventDefault()
  if (drag.dataTransfer) drag.dataTransfer.dropEffect = 'move'
  dragOverEventId.value = event.id
  const bounds = (drag.currentTarget as HTMLElement).getBoundingClientRect()
  dragInsertPosition.value = drag.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after'
}

async function dropOnEvent(event: TimelineEvent, drag: DragEvent) {
  drag.preventDefault()
  const draggedId = draggedEventId.value
  const insertPosition = dragInsertPosition.value
  draggedEventId.value = null
  dragOverEventId.value = null
  dragInsertPosition.value = null
  if (draggedId === null || draggedId === event.id) return

  const nextOrder = [...events.value]
  const from = nextOrder.findIndex(item => item.id === draggedId)
  if (from < 0) return

  const [moved] = nextOrder.splice(from, 1)
  const target = nextOrder.findIndex(item => item.id === event.id)
  const targetBounds = (drag.currentTarget as HTMLElement).getBoundingClientRect()
  const position = insertPosition ?? (drag.clientY < targetBounds.top + targetBounds.height / 2 ? 'before' : 'after')
  const insertAt = position === 'after' ? target + 1 : target
  nextOrder.splice(insertAt, 0, moved!)
  reorderError.value = ''
  try {
    await reorderEvents(nextOrder.map(item => item.id))
  } catch (error) {
    reorderError.value = error instanceof Error ? error.message : 'Could not reorder the timeline.'
  }
}

function endDragging() {
  draggedEventId.value = null
  dragOverEventId.value = null
  dragInsertPosition.value = null
}

// ---- event type styling ----
const EVENT_STYLES: Record<string, { icon: unknown; colorClass: string }> = {
  scene_activated: { icon: Play, colorClass: 'event-scene-active' },
  scene_closed: { icon: Square, colorClass: 'event-scene-closed' },
  entity_action: { icon: Zap, colorClass: 'event-entity' },
  beat: { icon: Zap, colorClass: 'event-beat' },
  beat_outcome: { icon: Zap, colorClass: 'event-beat' },
  free_note: { icon: MessageSquare, colorClass: 'event-note' },
  combat_started: { icon: Swords, colorClass: 'event-combat-start' },
  combat_ended: { icon: CheckCircle, colorClass: 'event-combat-end' },
  combatant_down: { icon: Swords, colorClass: 'event-combat-down' },
  combat_attack: { icon: Swords, colorClass: 'event-default' },
  combat_action: { icon: Zap, colorClass: 'event-default' },
  combatant_changed: { icon: HeartPulse, colorClass: 'event-default' },
  condition_changed: { icon: HeartPulse, colorClass: 'event-default' },
  fear_changed: { icon: Gauge, colorClass: 'event-default' },
}


function getStyle(eventType: string) {
  return EVENT_STYLES[eventType] ?? { icon: MessageSquare, colorClass: 'event-default' }
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr + 'Z')
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

// ---- inline editing ----
const editingId = ref<number | null>(null)
const editDraft = ref('')

function startEdit(id: number, currentContent: string) {
  editingId.value = id
  editDraft.value = currentContent
}

function cancelEdit() {
  editingId.value = null
  editDraft.value = ''
}

async function saveEdit(id: number) {
  const trimmed = editDraft.value.trim()
  if (!trimmed) return
  await editEvent(id, trimmed)
  editingId.value = null
  editDraft.value = ''
}

function onEditKeydown(e: KeyboardEvent, id: number) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    saveEdit(id)
  } else if (e.key === 'Escape') {
    cancelEdit()
  }
}

// ---- entity picker ----
const pickerOpenForId = ref<number | null>(null)

function openPicker(id: number) {
  pickerOpenForId.value = id
}

function closePicker() {
  pickerOpenForId.value = null
}

async function handleEntitySelect(entity: { entityType: string; entitySlug: string; name: string }) {
  const id = pickerOpenForId.value
  if (id === null) return
  const existing = eventEntities.value[id] ?? []
  const alreadyLinked = existing.some(e => e.entityType === entity.entityType && e.entitySlug === entity.entitySlug)
  if (!alreadyLinked) {
    await setEventEntities(id, [...existing, { entityType: entity.entityType, entitySlug: entity.entitySlug }])
  }
  closePicker()
}

async function removeEntity(eventId: number, entity: TimelineEventEntity) {
  const existing = eventEntities.value[eventId] ?? []
  await setEventEntities(eventId, existing.filter(e => !(e.entityType === entity.entityType && e.entitySlug === entity.entitySlug)))
}
</script>

<template>
  <div class="timeline-cleanup">
    <div class="timeline-list">
      <div v-if="events.length === 0" class="timeline-empty ui-muted">
        No timeline events captured for this session.
      </div>

      <template v-for="event in events" :key="event.id">
        <div
          class="event-row ui-divider"
          draggable="true"
          :class="[
            getStyle(event.eventType).colorClass,
            {
              'is-deleted': event.deleted,
              'is-editing': editingId === event.id,
              'is-dragging': draggedEventId === event.id,
              'is-drop-before': dragOverEventId === event.id && dragInsertPosition === 'before',
              'is-drop-after': dragOverEventId === event.id && dragInsertPosition === 'after'
            }
          ]"
          @dragstart="startDragging(event, $event)"
          @dragover="dragOver(event, $event)"
          @drop="dropOnEvent(event, $event)"
          @dragend="endDragging"
        >
        <span
          class="drag-handle"
          title="Drag to reorder"
        >
          <GripVertical :size="13" />
        </span>
        <span v-if="dragOverEventId === event.id" class="drop-indicator" aria-hidden="true" />
        <!-- timestamp + icon -->
        <span class="event-time">{{ formatTime(event.createdAt) }}</span>
        <component :is="getStyle(event.eventType).icon" :size="13" class="event-icon" />

        <!-- content area -->
        <div class="event-body">
          <!-- edit mode -->
          <template v-if="editingId === event.id">
            <input
              v-model="editDraft"
              class="edit-input ui-underline-input"
              @keydown="onEditKeydown($event, event.id)"
            />
            <div class="edit-actions">
              <button class="btn-save ui-text-btn" @click="saveEdit(event.id)">Save</button>
              <button class="btn-cancel ui-text-btn" @click="cancelEdit">Cancel</button>
            </div>
          </template>

          <!-- display mode -->
          <template v-else>
            <span class="event-content" :class="{ 'is-struck': event.deleted }">
              {{ event.editedContent ?? event.content }}
              <span v-if="event.editedContent" class="edited-badge ui-label ui-label-accent">edited</span>
            </span>

            <!-- entity tags -->
            <div v-if="(eventEntities[event.id] ?? []).length > 0" class="entity-tags">
              <span
                v-for="ent in eventEntities[event.id]"
                :key="`${ent.entityType}-${ent.entitySlug}`"
                class="entity-tag ui-chip"
                :class="ent.entityType"
              >
                {{ ent.entitySlug }}
                <button class="entity-remove" @click="removeEntity(event.id, ent)">
                  <X :size="10" />
                </button>
              </span>
            </div>
          </template>
        </div>

        <!-- action buttons (hover) -->
        <div class="event-actions" v-if="editingId !== event.id">
          <button class="action-btn add-below-btn" title="Add a timeline event below" :aria-label="`Add a timeline event below ${event.content}`" @click="openAddBelow(event.id)">
            <Plus :size="12" />
          </button>
          <template v-if="event.deleted">
            <button class="action-btn undo-btn" title="Restore" @click="restoreEvent(event.id)">
              <Undo2 :size="12" />
            </button>
          </template>
          <template v-else>
            <button class="action-btn edit-btn" title="Edit" @click="startEdit(event.id, event.editedContent ?? event.content)">
              <Pencil :size="12" />
            </button>
            <button class="action-btn link-btn" title="Link entity" @click="openPicker(event.id)">
              <Link :size="12" />
            </button>
            <button class="action-btn delete-btn" title="Delete" @click="softDelete(event.id)">
              <Trash2 :size="12" />
            </button>
          </template>
        </div>
        </div>

        <div v-if="addingBelowEventId === event.id" class="add-event-form add-below-form">
          <label class="ui-label" :for="`recap-new-event-${event.id}`">Add a missed moment below this event</label>
          <div class="add-event-controls">
            <textarea
              :id="`recap-new-event-${event.id}`"
              class="ui-writing"
              v-model="newEventContent"
              rows="2"
              placeholder="What happened next?"
              :disabled="addingEvent"
              @keydown.meta.enter="submitNewEvent(event.id)"
              @keydown.ctrl.enter="submitNewEvent(event.id)"
            />
            <div class="add-event-buttons">
              <button class="ui-btn-outline" :disabled="!newEventContent.trim() || addingEvent" @click="submitNewEvent(event.id)">
                {{ addingEvent ? 'Adding…' : 'Add below' }}
              </button>
              <button class="add-event-cancel ui-text-btn" :disabled="addingEvent" @click="cancelAddBelow">Cancel</button>
            </div>
          </div>
          <p v-if="addEventError" class="add-event-error ui-error" role="alert">{{ addEventError }}</p>
        </div>
      </template>
    </div>

    <p v-if="reorderError" class="add-event-error ui-error" role="alert">{{ reorderError }}</p>

    <div v-if="addingBelowEventId === null" class="add-event-form add-event-end">
      <label class="ui-label" for="recap-new-event">Add a missed moment</label>
      <div class="add-event-controls">
        <textarea
          id="recap-new-event"
          class="ui-writing"
          v-model="newEventContent"
          rows="2"
          placeholder="What happened next?"
          :disabled="addingEvent"
          @keydown.meta.enter="submitNewEvent"
          @keydown.ctrl.enter="submitNewEvent"
        />
        <button class="ui-btn-outline" :disabled="!newEventContent.trim() || addingEvent" @click="submitNewEvent">
          {{ addingEvent ? 'Adding…' : 'Add to timeline' }}
        </button>
      </div>
      <p v-if="addEventError" class="add-event-error ui-error" role="alert">{{ addEventError }}</p>
    </div>

    <!-- status footer -->
    <div v-if="editedCount > 0 || deletedCount > 0" class="status-footer">
      <span v-if="deletedCount > 0" class="status-item deleted-count">{{ deletedCount }} deleted</span>
      <span v-if="editedCount > 0 && deletedCount > 0" class="status-sep">&middot;</span>
      <span v-if="editedCount > 0" class="status-item edited-count">{{ editedCount }} edited</span>
    </div>

    <!-- entity picker -->
    <EntityPickerPopover
      :visible="pickerOpenForId !== null"
      @select="handleEntitySelect"
      @close="closePicker"
    />
  </div>
</template>

<style scoped>
.timeline-cleanup { display: flex; flex-direction: column; gap: 0; }

/* add a missed moment: .ui-label, .ui-writing, .ui-btn-outline / .ui-text-btn; here only layout */
.add-event-form { display: flex; flex-direction: column; gap: 8px; padding: 18px 0 0; }
.add-event-controls { display: flex; align-items: flex-end; gap: 14px; }
.add-event-controls textarea { flex: 1; min-width: 0; min-height: 0; } /* rows="2" sets the height */
.add-event-buttons { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.add-below-form { margin: 4px 0 12px 50px; padding: 0 0 10px; }

.timeline-list { display: flex; flex-direction: column; }
.timeline-empty { padding: 40px 0; text-align: center; font-size: 13px; font-style: italic; }

/* event row: hairline from .ui-divider */
.event-row {
  position: relative;
  display: flex; align-items: flex-start; gap: 8px;
  padding: 10px 4px;
  transition: background var(--transition-fast);
  cursor: grab;
}
.event-row:active { cursor: grabbing; }
.event-row:hover { background: linear-gradient(90deg, var(--accent-bg), transparent 85%); }
.event-row.is-dragging { opacity: 0.4; }
.drop-indicator {
  position: absolute; left: 50px; right: 0; height: 2px; border-radius: 2px;
  background: linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 45%, transparent) 72%, transparent);
  box-shadow: 0 0 7px color-mix(in srgb, var(--accent) 45%, transparent);
  pointer-events: none; z-index: 2;
}
.event-row.is-drop-before .drop-indicator { top: -2px; }
.event-row.is-drop-after .drop-indicator { bottom: -2px; }
.event-row:hover .event-actions,
.event-row:focus-within .event-actions { opacity: 1; }
@media (hover: none) { .event-actions { opacity: 1; } }

/* deleted state */
.event-row.is-deleted { opacity: 0.45; }
.event-row.is-deleted:hover { opacity: 0.65; }

.event-time {
  color: var(--text-muted); font-size: 11px; font-variant-numeric: tabular-nums;
  min-width: 42px; padding-top: 2px; flex-shrink: 0;
}
.event-icon { flex-shrink: 0; margin-top: 2px; }
.drag-handle {
  display: inline-flex; flex-shrink: 0; margin: 0 -5px 0 -3px; padding-top: 2px;
  color: var(--text-muted); pointer-events: none;
}

.event-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.event-content { font-size: 13px; line-height: 1.55; color: var(--text-secondary); }
.event-content.is-struck { text-decoration: line-through; color: var(--text-muted); }

/* event type color rules */
.event-scene-active .event-icon,
.event-scene-active .event-content { color: var(--accent); }
.event-scene-closed .event-icon,
.event-scene-closed .event-content { color: var(--text-muted); }
.event-entity .event-content,
.event-beat .event-content { color: var(--text-primary); }
.event-note .event-content { color: var(--text-secondary); font-style: italic; }
.event-combat-start .event-icon,
.event-combat-start .event-content { color: var(--red); }
.event-combat-end .event-icon,
.event-combat-end .event-content { color: var(--green); }
.event-combat-down .event-icon { color: var(--red); }

/* combat / outside-Fear fold toggles: text button look from .ui-text-btn */

.edited-badge { margin-left: 6px; vertical-align: middle; } /* text style from .ui-label */

/* entity tags: chip look from .ui-chip, tinted per entity type */
.entity-tags { display: flex; flex-wrap: wrap; gap: 5px; }
.entity-tag { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; }
.entity-remove {
  display: none; padding: 0; margin: 0 -2px 0 0; background: none; border: none;
  cursor: pointer; color: currentColor; opacity: 0.6; line-height: 1;
  transition: opacity var(--transition-fast);
}
.entity-remove:hover { opacity: 1; }
.entity-tag:hover .entity-remove { display: inline-flex; }
.entity-tag.npc { color: var(--entity-npc); border-color: color-mix(in srgb, var(--entity-npc) 40%, transparent); }
.entity-tag.location { color: var(--entity-location); border-color: color-mix(in srgb, var(--entity-location) 40%, transparent); }
.entity-tag.faction { color: var(--entity-faction); border-color: color-mix(in srgb, var(--entity-faction) 40%, transparent); }
.entity-tag.item { color: var(--entity-item); border-color: color-mix(in srgb, var(--entity-item) 40%, transparent); }
.entity-tag.lore { color: var(--entity-lore); border-color: color-mix(in srgb, var(--entity-lore) 40%, transparent); }
.entity-tag.scene { color: var(--entity-scene, var(--accent)); border-color: color-mix(in srgb, var(--entity-scene, var(--accent)) 40%, transparent); }
.entity-tag.pc { color: var(--entity-pc); border-color: color-mix(in srgb, var(--entity-pc) 40%, transparent); }

/* inline edit: .ui-underline-input + .ui-text-btn */
.edit-input { font-size: 13px; }
.edit-actions { display: flex; gap: 16px; }
.btn-save { color: var(--accent); font-size: 12px; }
.btn-save:hover { color: var(--accent-hover); }
.btn-cancel { font-size: 12px; }

/* hover actions: bare icon buttons */
.event-actions {
  display: flex; gap: 4px; align-items: center; flex-shrink: 0;
  opacity: 0; transition: opacity var(--transition-fast);
}
.action-btn {
  display: inline-flex; padding: 3px; background: none; border: none; cursor: pointer;
  color: var(--text-muted); transition: color var(--transition-fast);
}
.action-btn:hover { color: var(--text-primary); }
.delete-btn:hover { color: var(--red); }
.undo-btn:hover,
.edit-btn:hover,
.add-below-btn:hover { color: var(--accent); }
.link-btn:hover { color: var(--entity-npc); }

/* status footer */
.status-footer { display: flex; gap: 6px; align-items: center; padding-top: 14px; font-size: 12px; color: var(--text-muted); }
.status-sep { color: var(--text-muted); }
.deleted-count { color: var(--red); }
.edited-count { color: var(--accent); }
</style>
