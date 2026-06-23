<script setup lang="ts">
import { Play, Square, Swords, CheckCircle, MessageSquare, Zap, Clock } from '@lucide/vue'
import type { TimelineEvent } from '~/server/utils/db'

const props = defineProps<{
  events: TimelineEvent[]
}>()

const emit = defineEmits<{
  'add-note': [content: string]
}>()

const noteInput = ref('')
const timelineEnd = ref<HTMLElement | null>(null)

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

function formatTime(dateStr: string): string {
  const d = new Date(dateStr + 'Z')
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function getStyle(eventType: string) {
  return EVENT_STYLES[eventType] ?? { icon: MessageSquare, colorClass: 'event-default' }
}

function submitNote() {
  const content = noteInput.value.trim()
  if (!content) return
  emit('add-note', content)
  noteInput.value = ''
}

watch(() => props.events.length, () => {
  nextTick(() => timelineEnd.value?.scrollIntoView({ behavior: 'smooth' }))
})

onMounted(() => {
  nextTick(() => timelineEnd.value?.scrollIntoView())
})
</script>

<template>
  <div class="timeline-container">
    <div class="timeline-header">
      <Clock :size="14" />
      <span>Timeline</span>
      <span class="event-count">{{ events.length }}</span>
    </div>

    <div class="timeline-list">
      <div v-if="events.length === 0" class="timeline-empty">
        No events yet. Activate a scene or add a note to start.
      </div>
      <div
        v-for="event in events"
        :key="event.id"
        class="timeline-event"
        :class="getStyle(event.eventType).colorClass"
      >
        <span class="event-time">{{ formatTime(event.createdAt) }}</span>
        <component :is="getStyle(event.eventType).icon" :size="13" class="event-icon" />
        <span class="event-content">{{ event.content }}</span>
      </div>
      <div ref="timelineEnd" />
    </div>

    <div class="timeline-input">
      <input
        v-model="noteInput"
        class="note-input"
        placeholder="Add a free note..."
        @keydown.enter="submitNote"
      />
      <button class="note-submit" :disabled="!noteInput.trim()" @click="submitNote">Add</button>
    </div>
  </div>
</template>

<style scoped>
.timeline-container {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.timeline-header {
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

.event-scene-active .event-icon, .event-scene-active .event-content { color: var(--accent); }
.event-scene-closed .event-icon { color: var(--text-muted); }
.event-scene-closed .event-content { color: var(--text-muted); }
.event-entity .event-content { color: var(--text-primary); }
.event-beat .event-content { color: var(--text-primary); }
.event-note .event-content { color: var(--text-secondary); font-style: italic; }
.event-combat-start .event-icon, .event-combat-start .event-content { color: var(--red); }
.event-combat-end .event-icon, .event-combat-end .event-content { color: var(--green); }
.event-combat-down .event-icon { color: var(--red); }

.timeline-input {
  display: flex;
  gap: 8px;
  padding: 10px 16px;
  position: relative;
}
.timeline-input::before {
  content: '';
  position: absolute;
  top: 0;
  left: 16px;
  right: 16px;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.25), transparent 80%);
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

.fade-enter-active, .fade-leave-active { transition: opacity 0.1s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
