<script setup lang="ts">
import { ChevronDown, ChevronRight, Plus, Link, Moon, Check, X, Trash2 } from '@lucide/vue'
import type { Thread, ThreadDevelopment, ThreadEntity } from '~/server/utils/db'

const props = defineProps<{
  thread: Thread
  developments: ThreadDevelopment[]
  entities: ThreadEntity[]
  sessionId: number
}>()

const emit = defineEmits<{
  addDevelopment: [threadId: number, sessionId: number, content: string]
  deleteDevelopment: [threadId: number, devId: number]
  updateThread: [id: number, updates: Record<string, unknown>]
  setEntities: [threadId: number, entities: { entityType: string; entitySlug: string }[]]
}>()

const expanded = ref(false)
const newDevContent = ref('')
const showEntityPicker = ref(false)

const statusLabel: Record<string, string> = {
  active: 'Active',
  dormant: 'Dormant',
  concluded: 'Concluded',
}

function handleAddDev() {
  const content = newDevContent.value.trim()
  if (!content) return
  emit('addDevelopment', props.thread.id, props.sessionId, content)
  newDevContent.value = ''
}

function handleDeleteDev(devId: number) {
  emit('deleteDevelopment', props.thread.id, devId)
}

function handleDevKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    handleAddDev()
  }
}

function handleEntitySelect(entity: { entityType: string; entitySlug: string }) {
  const existing = props.entities.map(e => ({ entityType: e.entityType, entitySlug: e.entitySlug }))
  const alreadyLinked = existing.some(e => e.entityType === entity.entityType && e.entitySlug === entity.entitySlug)
  if (!alreadyLinked) {
    emit('setEntities', props.thread.id, [...existing, { entityType: entity.entityType, entitySlug: entity.entitySlug }])
  }
  showEntityPicker.value = false
}

function handleRemoveEntity(ent: ThreadEntity) {
  const remaining = props.entities
    .filter(e => !(e.entityType === ent.entityType && e.entitySlug === ent.entitySlug))
    .map(e => ({ entityType: e.entityType, entitySlug: e.entitySlug }))
  emit('setEntities', props.thread.id, remaining)
}

function markDormant() {
  emit('updateThread', props.thread.id, { status: 'dormant' })
}

function markActive() {
  emit('updateThread', props.thread.id, { status: 'active' })
}

function conclude() {
  const now = new Date().toISOString()
  emit('updateThread', props.thread.id, { status: 'concluded', concludedAt: now })
}
</script>

<template>
  <div class="thread-card" :class="[`status-${thread.status}`]">
    <!-- Header (always visible) -->
    <button class="card-header" @click="expanded = !expanded">
      <span class="status-badge" :class="`badge-${thread.status}`">{{ statusLabel[thread.status] ?? thread.status }}</span>
      <span class="thread-title">{{ thread.title }}</span>
      <span v-if="entities.length" class="entity-tags">
        <span
          v-for="ent in entities.slice(0, 3)"
          :key="`${ent.entityType}-${ent.entitySlug}`"
          class="entity-chip"
          :class="ent.entityType"
        >{{ ent.entitySlug }}</span>
        <span v-if="entities.length > 3" class="entity-chip more">+{{ entities.length - 3 }}</span>
      </span>
      <component :is="expanded ? ChevronDown : ChevronRight" :size="13" class="expand-icon" />
    </button>

    <!-- Expanded body -->
    <div v-if="expanded" class="card-body">
      <!-- Description if present -->
      <p v-if="thread.description" class="thread-description">{{ thread.description }}</p>

      <!-- Development log -->
      <div class="dev-section">
        <div class="dev-label">Development Log</div>
        <div v-if="!developments.length" class="dev-empty">No developments recorded yet.</div>
        <div v-for="dev in developments" :key="dev.id" class="dev-entry">
          <span class="dev-session">Session {{ dev.sessionId }}</span>
          <span class="dev-content">{{ dev.content }}</span>
          <button class="dev-delete-btn" @click="handleDeleteDev(dev.id)">
            <Trash2 :size="11" />
          </button>
        </div>
      </div>

      <!-- Add development -->
      <div class="add-dev-row">
        <span class="dev-session">Session {{ sessionId }}</span>
        <input
          v-model="newDevContent"
          class="dev-input"
          placeholder="Add what happened this session..."
          @keydown="handleDevKeydown"
        />
        <button
          class="dev-add-btn"
          :disabled="!newDevContent.trim()"
          @click="handleAddDev"
        >
          <Plus :size="12" />
        </button>
      </div>

      <!-- Linked entities -->
      <div class="entity-section">
        <div class="entity-section-label">Linked Entities</div>
        <div class="entity-list">
          <span
            v-for="ent in entities"
            :key="`${ent.entityType}-${ent.entitySlug}`"
            class="entity-chip removable"
            :class="ent.entityType"
          >
            {{ ent.entitySlug }}
            <button class="entity-remove" @click.stop="handleRemoveEntity(ent)">
              <X :size="9" />
            </button>
          </span>
          <button class="link-entity-btn" @click="showEntityPicker = true">
            <Link :size="11" />
            Link entity
          </button>
        </div>
      </div>

      <!-- Status actions -->
      <div class="status-actions">
        <button v-if="thread.status === 'active'" class="action-btn dormant-btn" @click="markDormant">
          <Moon :size="11" />
          Mark Dormant
        </button>
        <button v-if="thread.status === 'dormant'" class="action-btn active-btn" @click="markActive">
          <Check :size="11" />
          Reactivate
        </button>
        <button v-if="thread.status !== 'concluded'" class="action-btn conclude-btn" @click="conclude">
          <Check :size="11" />
          Conclude
        </button>
      </div>
    </div>

    <!-- Entity picker -->
    <EntityPickerPopover
      :visible="showEntityPicker"
      @select="handleEntitySelect"
      @close="showEntityPicker = false"
    />
  </div>
</template>

<style scoped>
.thread-card {
  position: relative;
  transition: opacity var(--transition-fast);
}
/* row divider, same as .ui-row in assets/css/ui.css */
.thread-card::after {
  content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 1px; pointer-events: none;
  background: linear-gradient(90deg, var(--accent-line), transparent 80%);
}

.thread-card.status-dormant {
  opacity: 0.65;
}

.thread-card.status-concluded {
  opacity: 0.45;
}

/* Header */
.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  background: none;
  border: none;
  padding: 14px 8px;
  cursor: pointer;
  text-align: left;
  color: var(--text-primary);
  font-family: inherit;
  border-radius: 0;
  transition: background var(--transition-fast);
}

.card-header:hover {
  background: linear-gradient(90deg, var(--accent-bg), transparent 85%);
}

/* Status badges */
.status-badge {
  font-size: 10px;
  padding: 1px 8px;
  border: 1px solid currentColor;
  border-radius: 999px;
  flex-shrink: 0;
  order: 2;
}
.status-badge.badge-active, .status-badge.badge-dormant, .status-badge.badge-concluded { background: none; }

.badge-active {
  background: rgba(74, 222, 128, 0.12);
  color: var(--green);
}

.badge-dormant {
  background: rgba(234, 179, 8, 0.12);
  color: #d4a017;
}

.badge-concluded {
  background: var(--bg-secondary);
  color: var(--text-muted);
}

/* Thread title */
.thread-title {
  flex: 1;
  font-size: 17px;
  font-family: var(--font-display);
  font-weight: 400;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Entity tags in collapsed header */
.entity-tags {
  display: flex;
  gap: 4px;
  flex-wrap: nowrap;
  flex-shrink: 0;
}

.entity-chip {
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 8px;
  color: var(--text-muted);
  border: 1px solid var(--border);
  background: var(--bg-secondary);
  white-space: nowrap;
}

.entity-chip.npc { border-color: var(--entity-npc); color: var(--entity-npc); background: rgba(0,0,0,0); }
.entity-chip.location { border-color: var(--entity-location); color: var(--entity-location); background: rgba(0,0,0,0); }
.entity-chip.faction { border-color: var(--entity-faction); color: var(--entity-faction); background: rgba(0,0,0,0); }
.entity-chip.item { border-color: var(--entity-item); color: var(--entity-item); background: rgba(0,0,0,0); }
.entity-chip.lore { border-color: var(--entity-lore); color: var(--entity-lore); background: rgba(0,0,0,0); }

.entity-chip.removable {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.entity-chip.more {
  color: var(--text-muted);
  border-color: var(--border);
}

.expand-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}

/* Expanded body */
.card-body {
  padding: 0 8px 18px 30px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.thread-description {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
  margin: 0;
}

/* Development log */
.dev-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dev-label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-muted);
  font-weight: 600;
}

.dev-empty {
  font-size: 12px;
  color: var(--text-muted);
  font-style: italic;
}

.dev-entry {
  display: flex;
  gap: 8px;
  align-items: baseline;
}

.dev-delete-btn {
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-muted);
  padding: 0;
  display: inline-flex;
  align-items: center;
  opacity: 0;
  transition: opacity var(--transition-fast), color var(--transition-fast);
  flex-shrink: 0;
  margin-left: auto;
}

.dev-entry:hover .dev-delete-btn {
  opacity: 1;
}

.dev-delete-btn:hover {
  color: var(--red);
}

.dev-session {
  font-size: 10px;
  color: var(--accent);
  flex-shrink: 0;
  min-width: 58px;
}

.dev-content {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
}

/* Add development row */
.add-dev-row {
  display: flex;
  align-items: center;
  gap: 8px;
  border-bottom: 1px solid var(--border);
  padding: 6px 0;
  transition: border-color var(--transition-fast);
}

.add-dev-row:focus-within {
  border-bottom-color: var(--accent);
}

.dev-input {
  flex: 1;
  background: none;
  border: none;
  color: var(--text-primary);
  font-size: 12px;
  font-family: inherit;
  outline: none;
}

.dev-input::placeholder {
  color: var(--text-muted);
}

.dev-input:disabled {
  opacity: 0.5;
}

.dev-add-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  cursor: pointer;
  padding: 3px 5px;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}

.dev-add-btn:hover:not(:disabled) {
  color: var(--accent);
  border-color: var(--accent);
}

.dev-add-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Entity section */
.entity-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.entity-section-label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-muted);
  font-weight: 600;
}

.entity-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.entity-remove {
  background: none;
  border: none;
  cursor: pointer;
  color: inherit;
  padding: 0;
  display: inline-flex;
  align-items: center;
  opacity: 0.6;
  transition: opacity var(--transition-fast);
}

.entity-remove:hover {
  opacity: 1;
}

.link-entity-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: 1px dashed var(--border);
  border-radius: 8px;
  color: var(--text-muted);
  font-size: 10px;
  font-family: inherit;
  padding: 2px 8px;
  cursor: pointer;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}

.link-entity-btn:hover {
  color: var(--accent);
  border-color: var(--accent);
}

/* Status actions */
.status-actions {
  display: flex;
  gap: 8px;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 11px;
  font-family: inherit;
  padding: 3px 11px;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);
  color: var(--text-muted);
}

.action-btn:hover {
  color: var(--text-primary);
  background: var(--bg-hover);
}

.dormant-btn:hover {
  color: #d4a017;
  border-color: #d4a017;
}

.active-btn:hover {
  color: var(--green);
  border-color: var(--green);
}

.conclude-btn:hover {
  color: var(--text-muted);
  border-color: var(--text-muted);
}
</style>
