<script setup lang="ts">
import type { Session } from '~/server/utils/db'

const api = useApi()
const router = useRouter()
const returningSession = ref<Session | null>(null)

const { data: sessions, refresh } = await useAsyncData('sessions', () =>
  api.get<Session[]>('/api/sessions')
)

const running = computed(() => sessions.value?.find(s => s.phase === 'run') ?? null)
const ready = computed(() => sessions.value?.filter(s => s.phase === 'ready') ?? [])
const prep = computed(() => sessions.value?.filter(s => s.phase === 'prep') ?? [])
const archive = computed(() =>
  sessions.value?.filter(s => s.phase === 'recap' || s.phase === 'finished') ?? []
)

async function createSession() {
  await api.post('/api/sessions', {})
  refresh()
}

function navigateTo(s: Session) {
  const phase = s.phase === 'ready' ? 'prep' : s.phase
  router.push(`/sessions/${s.id}/${phase}`)
}

async function markReady(s: Session, e: MouseEvent) {
  e.stopPropagation()
  await api.post(`/api/sessions/${s.id}/mark-ready`, {})
  refresh()
}

async function markPrep(s: Session, e: MouseEvent) {
  e.stopPropagation()
  if (s.phase === 'run') {
    returningSession.value = s
    return
  }
  await api.post(`/api/sessions/${s.id}/mark-prep`, {})
  refresh()
}

async function returnedToPrep() {
  returningSession.value = null
  await refresh()
}

// --- Drag-to-reorder ---
const draggedId = ref<number | null>(null)
const dragOverId = ref<number | null>(null)

function onDragStart(id: number) {
  draggedId.value = id
}

function onDragOver(id: number, e: DragEvent) {
  e.preventDefault()
  dragOverId.value = id
}

function onDragEnd() {
  draggedId.value = null
  dragOverId.value = null
}

async function onDrop(targetId: number, zone: 'ready' | 'prep') {
  if (draggedId.value === null || draggedId.value === targetId) {
    draggedId.value = null
    dragOverId.value = null
    return
  }
  const zoneItems = zone === 'ready' ? ready.value : prep.value
  const fromIndex = zoneItems.findIndex(s => s.id === draggedId.value)
  const toIndex = zoneItems.findIndex(s => s.id === targetId)
  if (fromIndex === -1) {
    draggedId.value = null
    dragOverId.value = null
    return
  }
  const reordered = [...zoneItems]
  const [moved] = reordered.splice(fromIndex, 1)
  reordered.splice(toIndex, 0, moved)
  draggedId.value = null
  dragOverId.value = null
  const combined = zone === 'ready'
    ? [...reordered, ...prep.value]
    : [...ready.value, ...reordered]
  await api.patch('/api/sessions/reorder', { orderedIds: combined.map(s => s.id) })
  refresh()
}

function displayName(s: Session): string {
  return s.title || s.vaultSessionSlug
}

// --- Inline rename ---
const editingId = ref<number | null>(null)
const editingTitle = ref('')

function startEdit(id: number, currentTitle: string, e: Event) {
  e.stopPropagation()
  editingId.value = id
  editingTitle.value = currentTitle
}

async function commitEdit(id: number) {
  if (editingId.value !== id) return
  editingId.value = null
  await api.put(`/api/sessions/${id}`, { title: editingTitle.value.trim() || null })
  refresh()
}

function cancelEdit() {
  editingId.value = null
}

watch(editingId, async (id) => {
  if (id !== null) {
    await nextTick()
    ;(document.getElementById(`title-input-${id}`) as HTMLInputElement)?.focus()
  }
})

function formatDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso.includes('T') ? iso : iso + 'Z')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
</script>

<template>
  <div class="sessions-page">
    <Teleport to="#page-title">
      <h1 class="topbar-h1">Sessions</h1>
    </Teleport>

    <div class="page-actions">
      <button class="new-btn" @click="createSession">+ New Session</button>
    </div>

    <!-- RUNNING -->
    <template v-if="running">
      <div class="section-head">
        <span class="section-label">Running</span>
        <div class="section-line" />
      </div>
      <div class="row row--run" @click="navigateTo(running)">
        <span class="row-num run-num">{{ running.sessionNumber }}</span>
        <input
          v-if="editingId === running.id"
          :id="`title-input-${running.id}`"
          v-model="editingTitle"
          class="inline-title-input"
          placeholder="Session title..."
          @click.stop
          @keydown.enter.prevent="commitEdit(running.id)"
          @keydown.escape="cancelEdit()"
          @blur="commitEdit(running.id)"
        />
        <span v-else class="row-name" :class="{ dim: !running.title }">{{ displayName(running) }}</span>
        <button v-show="editingId !== running.id" class="row-action" @click.stop="startEdit(running.id, running.title ?? '', $event)">Rename</button>
        <button v-show="editingId !== running.id" class="row-action return-action" @click.stop="markPrep(running, $event)">Back to prep</button>
        <span v-show="editingId !== running.id" class="phase-badge badge-run">Running</span>
      </div>
    </template>

    <!-- READY TO RUN -->
    <template v-if="ready.length">
      <div class="section-head">
        <span class="section-label">Ready to Run</span>
        <div class="section-line" />
      </div>
      <div
        v-for="s in ready"
        :key="s.id"
        class="row row--ready"
        :class="{ 'drag-over': dragOverId === s.id }"
        draggable="true"
        @dragstart="onDragStart(s.id)"
        @dragover="onDragOver(s.id, $event)"
        @dragend="onDragEnd"
        @drop="onDrop(s.id, 'ready')"
        @click="navigateTo(s)"
      >
        <span class="drag-grip"><span /><span /><span /></span>
        <input
          v-if="editingId === s.id"
          :id="`title-input-${s.id}`"
          v-model="editingTitle"
          class="inline-title-input"
          placeholder="Session title..."
          @click.stop
          @keydown.enter.prevent="commitEdit(s.id)"
          @keydown.escape="cancelEdit()"
          @blur="commitEdit(s.id)"
        />
        <span v-else class="row-name" :class="{ dim: !s.title }">{{ displayName(s) }}</span>
        <button v-show="editingId !== s.id" class="row-action" @click.stop="startEdit(s.id, s.title ?? '', $event)">Rename</button>
        <button v-show="editingId !== s.id" class="row-action" @click="markPrep(s, $event)">Back to prep</button>
        <span v-show="editingId !== s.id" class="phase-badge badge-ready">Ready</span>
      </div>
    </template>

    <!-- IN PREPARATION -->
    <div class="section-head">
      <span class="section-label">In Preparation</span>
      <div class="section-line" />
    </div>
    <template v-if="prep.length">
      <div
        v-for="s in prep"
        :key="s.id"
        class="row"
        :class="{ 'drag-over': dragOverId === s.id }"
        draggable="true"
        @dragstart="onDragStart(s.id)"
        @dragover="onDragOver(s.id, $event)"
        @dragend="onDragEnd"
        @drop="onDrop(s.id, 'prep')"
        @click="navigateTo(s)"
      >
        <span class="drag-grip"><span /><span /><span /></span>
        <input
          v-if="editingId === s.id"
          :id="`title-input-${s.id}`"
          v-model="editingTitle"
          class="inline-title-input"
          placeholder="Session title..."
          @click.stop
          @keydown.enter.prevent="commitEdit(s.id)"
          @keydown.escape="cancelEdit()"
          @blur="commitEdit(s.id)"
        />
        <span v-else class="row-name" :class="{ dim: !s.title }">{{ displayName(s) }}</span>
        <button v-show="editingId !== s.id" class="row-action" @click.stop="startEdit(s.id, s.title ?? '', $event)">Rename</button>
        <button v-show="editingId !== s.id" class="row-action" @click="markReady(s, $event)">Mark ready</button>
        <span v-show="editingId !== s.id" class="phase-badge badge-prep">Prep</span>
      </div>
    </template>
    <div v-else class="empty-state">
      No sessions in preparation — click New Session to start one.
    </div>

    <!-- ARCHIVE -->
    <div class="section-head">
      <span class="section-label">Archive</span>
      <div class="section-line" />
    </div>
    <template v-if="archive.length">
      <div
        v-for="s in archive"
        :key="s.id"
        class="row"
        @click="navigateTo(s)"
      >
        <span class="row-num">{{ s.sessionNumber }}</span>
        <span class="row-name dim">{{ displayName(s) || s.vaultSessionSlug }}</span>
        <span
          class="phase-badge"
          :class="s.phase === 'recap' ? 'badge-recap' : 'badge-finished'"
        >
          {{ s.phase === 'recap' ? 'Recap' : 'Finished' }}
        </span>
        <span class="row-date">{{ formatDate(s.runStartedAt) }}</span>
      </div>
    </template>
    <div v-else class="empty-state">No sessions played yet.</div>
    <ReturnToPrepDialog v-if="returningSession" :session-id="returningSession.id" @cancel="returningSession = null" @returned="returnedToPrep" />
  </div>
</template>

<style scoped>
.sessions-page {
  padding: 28px 32px;
}

.topbar-h1 {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 400;
  color: var(--accent);
  margin: 0;
}

.page-actions {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 20px;
}

.new-btn {
  font-size: 12px;
  color: var(--accent);
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-md);
  padding: 6px 14px;
  font-weight: 500;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.new-btn:hover {
  border-color: var(--accent);
  background: rgba(208, 152, 92, 0.14);
}

.section-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 18px;
  margin-bottom: 4px;
}

.section-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.1px;
  text-transform: uppercase;
  color: var(--text-muted);
  white-space: nowrap;
}

.section-line {
  flex: 1;
  height: 1px;
  background: var(--border);
}

/* Open rows — no card border, no background fill */
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 4px 8px 2px;
  border-left: 2px solid transparent;
  cursor: pointer;
  transition: background var(--transition-fast), border-color var(--transition-fast);
}
.row + .row {
  border-top: 1px solid rgba(30, 48, 64, 0.5);
}
.row:hover { background: rgba(255, 255, 255, 0.02); }
.row:hover .row-action { opacity: 1; }

.row--run {
  border-left-color: var(--green);
  background: rgba(80, 138, 112, 0.04);
}
.row--run:hover { background: rgba(80, 138, 112, 0.08); }

.row--ready {
  border-left-color: rgba(208, 152, 92, 0.5);
  background: rgba(208, 152, 92, 0.03);
}
.row--ready:hover { background: rgba(208, 152, 92, 0.06); }

.row.drag-over {
  background: rgba(208, 152, 92, 0.08);
  border-top-color: var(--accent-border);
}

.drag-grip {
  display: inline-flex;
  flex-direction: column;
  gap: 2.5px;
  padding: 2px 1px;
  flex-shrink: 0;
  opacity: 0.3;
  cursor: grab;
}
.drag-grip span {
  display: block;
  width: 9px;
  height: 1.5px;
  background: var(--text-secondary);
  border-radius: 1px;
}
.row:hover .drag-grip { opacity: 0.65; }

.row-num {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-muted);
  min-width: 20px;
  text-align: right;
  flex-shrink: 0;
}
.run-num { color: var(--green); }

.row-name {
  flex: 1;
  font-size: 13px;
  color: var(--text-primary);
  font-family: var(--font-display);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.row-name.dim {
  color: var(--text-secondary);
  font-style: italic;
}

.row-date {
  font-size: 10px;
  color: var(--text-muted);
  white-space: nowrap;
}

.row-action {
  font-size: 9px;
  color: var(--text-muted);
  background: transparent;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 2px 8px;
  cursor: pointer;
  white-space: nowrap;
  opacity: 0;
  transition: opacity var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast);
  font-family: inherit;
}
.row-action:hover {
  border-color: var(--accent-border);
  color: var(--accent);
}
.row-action:focus-visible { opacity: 1; outline: 2px solid var(--accent); outline-offset: 2px; }
.return-action { opacity: 1; color: var(--accent); border-color: var(--accent-border); }
@media (max-width: 600px) {
  .sessions-page { padding: 20px 14px; }
  .row--run { flex-wrap: wrap; }
  .row--run .row-name { min-width: 50%; }
  .row-action { opacity: 1; }
}

.phase-badge {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  padding: 2px 7px;
  border-radius: 3px;
  white-space: nowrap;
  flex-shrink: 0;
}
.badge-prep     { color: var(--blue);        background: var(--blue-bg); }
.badge-ready    { color: var(--accent);      background: var(--accent-bg); }
.badge-run      { color: var(--green);       background: var(--green-bg); }
.badge-recap    { color: var(--orange);      background: var(--orange-bg); }
.badge-finished { color: var(--text-muted);  background: transparent; }

.inline-title-input {
  flex: 1;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--accent-border);
  color: var(--text-primary);
  font-size: 13px;
  font-family: var(--font-display);
  padding: 0 2px 1px;
  outline: none;
  min-width: 0;
}
.inline-title-input::placeholder { color: var(--text-muted); font-style: italic; }

.empty-state {
  padding: 16px 4px;
  color: var(--text-muted);
  font-size: 12px;
  font-style: italic;
}
</style>
