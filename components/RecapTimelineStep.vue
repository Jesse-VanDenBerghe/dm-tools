<script setup lang="ts">
import { Play, Square, Swords, CheckCircle, MessageSquare, Zap, Pencil, Trash2, Undo2, Link, X, Plus, GripVertical } from '@lucide/vue'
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
      <div v-if="events.length === 0" class="timeline-empty">
        No timeline events captured for this session.
      </div>

      <template v-for="event in events" :key="event.id">
        <div
          class="event-row"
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
              class="edit-input"
              @keydown="onEditKeydown($event, event.id)"
            />
            <div class="edit-actions">
              <button class="btn-save" @click="saveEdit(event.id)">Save</button>
              <button class="btn-cancel" @click="cancelEdit">Cancel</button>
            </div>
          </template>

          <!-- display mode -->
          <template v-else>
            <span class="event-content" :class="{ 'is-struck': event.deleted }">
              {{ event.editedContent ?? event.content }}
              <span v-if="event.editedContent" class="edited-badge">edited</span>
            </span>

            <!-- entity tags -->
            <div v-if="(eventEntities[event.id] ?? []).length > 0" class="entity-tags">
              <span
                v-for="ent in eventEntities[event.id]"
                :key="`${ent.entityType}-${ent.entitySlug}`"
                class="entity-tag"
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
          <label :for="`recap-new-event-${event.id}`">Add a missed moment below this event</label>
          <div class="add-event-controls">
            <textarea
              :id="`recap-new-event-${event.id}`"
              v-model="newEventContent"
              rows="2"
              placeholder="What happened next?"
              :disabled="addingEvent"
              @keydown.meta.enter="submitNewEvent(event.id)"
              @keydown.ctrl.enter="submitNewEvent(event.id)"
            />
            <div class="add-event-buttons">
              <button :disabled="!newEventContent.trim() || addingEvent" @click="submitNewEvent(event.id)">
                {{ addingEvent ? 'Adding…' : 'Add below' }}
              </button>
              <button class="add-event-cancel" :disabled="addingEvent" @click="cancelAddBelow">Cancel</button>
            </div>
          </div>
          <p v-if="addEventError" class="add-event-error" role="alert">{{ addEventError }}</p>
        </div>
      </template>
    </div>

    <p v-if="reorderError" class="add-event-error" role="alert">{{ reorderError }}</p>

    <div v-if="addingBelowEventId === null" class="add-event-form add-event-end">
      <label for="recap-new-event">Add a missed moment</label>
      <div class="add-event-controls">
        <textarea
          id="recap-new-event"
          v-model="newEventContent"
          rows="2"
          placeholder="What happened next?"
          :disabled="addingEvent"
          @keydown.meta.enter="submitNewEvent"
          @keydown.ctrl.enter="submitNewEvent"
        />
        <button :disabled="!newEventContent.trim() || addingEvent" @click="submitNewEvent">
          {{ addingEvent ? 'Adding…' : 'Add to timeline' }}
        </button>
      </div>
      <p v-if="addEventError" class="add-event-error" role="alert">{{ addEventError }}</p>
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
.timeline-cleanup {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.add-event-form {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 16px 0 0;
}
.add-event-end {
  border-top: 1px solid var(--border);
}
.add-event-form label {
  color: var(--text-secondary);
  font-size: 12px;
}
.add-event-controls {
  display: flex;
  align-items: stretch;
  gap: 8px;
}
.add-event-controls textarea {
  flex: 1;
  min-width: 0;
  resize: vertical;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font: inherit;
  font-size: 12px;
  padding: 7px 9px;
}
.add-event-controls textarea:focus {
  border-color: var(--accent);
  outline: none;
}
.add-event-controls button {
  align-self: flex-end;
  white-space: nowrap;
  padding: 7px 10px;
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-sm);
  background: var(--accent-bg);
  color: var(--accent);
  font-size: 11px;
  cursor: pointer;
}
.add-event-controls button:disabled {
  opacity: 0.45;
  cursor: default;
}
.add-event-buttons {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: stretch;
  gap: 4px;
}
.add-event-controls .add-event-cancel {
  border-color: transparent;
  background: transparent;
  color: var(--text-muted);
}
.add-event-controls .add-event-cancel:hover {
  color: var(--text-secondary);
}
.add-below-form {
  margin: 0 0 8px 50px;
  padding: 8px 10px;
  border-left: 2px solid var(--accent-border);
  background: var(--bg-secondary);
}
.add-event-error {
  margin: 0;
  color: var(--red);
  font-size: 11px;
}

.timeline-list {
  display: flex;
  flex-direction: column;
}

.timeline-empty {
  padding: 40px 0;
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
  font-style: italic;
}

/* event row */
.event-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 0;
  border-bottom: 1px solid transparent;
  transition: background var(--transition-fast);
  border-radius: var(--radius-sm);
  cursor: grab;
}
.event-row:active { cursor: grabbing; }
.event-row:hover {
  background: rgba(208, 152, 92, 0.04);
}
.event-row { position: relative; }
.event-row.is-dragging {
  opacity: 0.4;
}
.drop-indicator {
  position: absolute;
  left: 50px;
  right: 0;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 45%, transparent) 72%, transparent);
  box-shadow: 0 0 7px color-mix(in srgb, var(--accent) 45%, transparent);
  pointer-events: none;
  z-index: 2;
}
.event-row.is-drop-before .drop-indicator { top: -2px; }
.event-row.is-drop-after .drop-indicator { bottom: -2px; }
.event-row:hover .event-actions {
  opacity: 1;
}
.event-row:focus-within .event-actions {
  opacity: 1;
}
@media (hover: none) {
  .event-actions {
    opacity: 1;
  }
}

/* deleted state */
.event-row.is-deleted {
  opacity: 0.45;
}
.event-row.is-deleted:hover {
  opacity: 0.65;
}

.event-time {
  color: var(--text-muted);
  font-size: 10px;
  min-width: 42px;
  padding-top: 2px;
  flex-shrink: 0;
}

.event-icon {
  flex-shrink: 0;
  margin-top: 1px;
}
.drag-handle {
  display: inline-flex;
  flex-shrink: 0;
  margin: 0 -5px 0 -3px;
  padding-top: 1px;
  color: var(--text-muted);
  pointer-events: none;
}
.drag-handle:hover,
.drag-handle:focus-visible {
  color: var(--accent);
}

.event-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.event-content {
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-secondary);
}
.event-content.is-struck {
  text-decoration: line-through;
  color: var(--text-muted);
}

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

/* edited badge */
.edited-badge {
  margin-left: 6px;
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--accent);
  opacity: 0.7;
  vertical-align: middle;
}

/* entity tags */
.entity-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.entity-tag {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 10px;
  border: 1px solid transparent;
  transition: opacity var(--transition-fast), border-color var(--transition-fast);
  opacity: 0.85;
}
.entity-tag:hover {
  opacity: 1;
}
.entity-remove {
  display: none;
  background: none;
  border: none;
  padding: 0;
  margin: 0 -2px 0 0;
  cursor: pointer;
  color: currentColor;
  opacity: 0.6;
  line-height: 1;
  transition: opacity var(--transition-fast);
}
.entity-remove:hover {
  opacity: 1;
}
.entity-tag:hover .entity-remove {
  display: inline-flex;
}

.entity-tag.npc { color: var(--entity-npc); background: color-mix(in srgb, var(--entity-npc) 12%, transparent); }
.entity-tag.location { color: var(--entity-location); background: color-mix(in srgb, var(--entity-location) 12%, transparent); }
.entity-tag.faction { color: var(--entity-faction); background: color-mix(in srgb, var(--entity-faction) 12%, transparent); }
.entity-tag.item { color: var(--entity-item); background: color-mix(in srgb, var(--entity-item) 12%, transparent); }
.entity-tag.lore { color: var(--entity-lore); background: color-mix(in srgb, var(--entity-lore) 12%, transparent); }
.entity-tag.scene { color: var(--entity-scene, var(--accent)); background: color-mix(in srgb, var(--entity-scene, var(--accent)) 12%, transparent); }
.entity-tag.pc { color: var(--entity-pc); background: color-mix(in srgb, var(--entity-pc) 12%, transparent); }

/* inline edit */
.edit-input {
  width: 100%;
  background: var(--bg-tertiary);
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12px;
  padding: 4px 8px;
  font-family: inherit;
  outline: none;
}

.edit-actions {
  display: flex;
  gap: 6px;
}

.btn-save,
.btn-cancel {
  background: none;
  border: none;
  font-size: 11px;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast), background var(--transition-fast);
}
.btn-save { color: var(--accent); }
.btn-save:hover { background: rgba(208, 152, 92, 0.12); }
.btn-cancel { color: var(--text-muted); }
.btn-cancel:hover { color: var(--text-secondary); }

/* action buttons */
.event-actions {
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity var(--transition-fast);
  flex-shrink: 0;
  align-items: center;
}

.action-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 3px;
  color: var(--text-muted);
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast), background var(--transition-fast);
}
.action-btn:hover { color: var(--text-secondary); background: var(--bg-hover); }
.delete-btn:hover { color: var(--red); }
.undo-btn:hover { color: var(--accent); }
.edit-btn:hover { color: var(--accent); }
.link-btn:hover { color: var(--entity-npc); }
.add-below-btn:hover { color: var(--accent); }

/* status footer */
.status-footer {
  display: flex;
  gap: 6px;
  align-items: center;
  padding-top: 14px;
  font-size: 11px;
  color: var(--text-muted);
}
.status-sep { color: var(--border); }
.deleted-count { color: var(--red); opacity: 0.8; }
.edited-count { color: var(--accent); opacity: 0.8; }
</style>
