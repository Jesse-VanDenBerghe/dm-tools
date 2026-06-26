<script setup lang="ts">
import { Play, Square, Swords, CheckCircle, MessageSquare, Zap, Pencil, Trash2, Undo2, Link, X } from '@lucide/vue'
import type { TimelineEventEntity } from '~/server/utils/db'

const props = defineProps<{ sessionId: number }>()

const { events, eventEntities, refresh, editEvent, softDelete, restoreEvent, setEventEntities, editedCount, deletedCount } = useRecapTimeline(props.sessionId)

onMounted(() => refresh())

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

      <div
        v-for="event in events"
        :key="event.id"
        class="event-row"
        :class="[
          getStyle(event.eventType).colorClass,
          { 'is-deleted': event.deleted, 'is-editing': editingId === event.id }
        ]"
      >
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
}
.event-row:hover {
  background: rgba(208, 152, 92, 0.04);
}
.event-row:hover .event-actions {
  opacity: 1;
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
