<script setup lang="ts">
import { Plus, GripVertical, Trash2, FileText, Clapperboard, ArrowRightCircle } from '@lucide/vue'
import type { SessionFlowBlock } from '~/server/utils/db'

const props = defineProps<{
  sessionId: number
}>()

const api = useApi()
const { blocks, addBlock, updateBlock, deleteBlock, reorder, refresh } = useSessionFlow(props.sessionId)

const showPickerAt = ref<number | null>(null)
const editingNoteId = ref<number | null>(null)
const editNoteText = ref('')
const browserVisible = ref(false)
const addingBlockType = ref<'scene' | 'backup'>('scene')
const addingAtIndex = ref(0)

interface VaultScene {
  data: Record<string, unknown>
  body: string
  slug: string
}
const sceneDataMap = ref<Record<string, VaultScene>>({})

async function loadSceneData() {
  const slugs = blocks.value
    .filter(b => b.sceneSlug)
    .map(b => b.sceneSlug!)
  const unique = [...new Set(slugs)]

  const results = await Promise.all(
    unique.map(slug => api.get<VaultScene>(`/api/vault/scene/${slug}`).catch(() => null))
  )

  const newMap: Record<string, VaultScene> = {}
  results.forEach((res, i) => {
    if (res) newMap[unique[i]] = res
  })
  sceneDataMap.value = newMap
}

onMounted(async () => {
  await refresh()
  await loadSceneData()
})

watch(() => blocks.value.length, () => loadSceneData())

function sceneName(slug: string): string {
  return String(sceneDataMap.value[slug]?.data?.name ?? slug)
}

function showPicker(index: number) {
  showPickerAt.value = showPickerAt.value === index ? null : index
}

async function addNoteBlock(index: number) {
  const added = await addBlock({ blockType: 'note', content: 'New note...', sortOrder: index })
  await reorder(blocks.value.map(b => b.id))
  showPickerAt.value = null
  const block = blocks.value.find(b => b.id === added.id)
  if (block) startEditNote(block)
}

function openSceneBrowser(index: number, type: 'scene' | 'backup') {
  addingBlockType.value = type
  addingAtIndex.value = index
  browserVisible.value = true
  showPickerAt.value = null
}

async function pullScene(slug: string) {
  await addBlock({ blockType: addingBlockType.value, sceneSlug: slug, sortOrder: addingAtIndex.value })
  await reorder(blocks.value.map(b => b.id))
  browserVisible.value = false
}

function startEditNote(block: SessionFlowBlock) {
  editingNoteId.value = block.id
  editNoteText.value = block.content ?? ''
}

async function saveNote(id: number) {
  await updateBlock(id, { content: editNoteText.value })
  editingNoteId.value = null
}

async function removeBlock(id: number) {
  await deleteBlock(id)
}

const SCENE_TYPE_COLORS: Record<string, string> = {
  roleplay: '#508a70',
  social: '#508a70',
  combat: '#c85060',
  exploration: '#c89064',
  puzzle: '#9080b8',
  travel: '#5a9aaa',
}

function sceneType(slug: string): string {
  return String(sceneDataMap.value[slug]?.data?.sceneType ?? '')
}

function typeColor(slug: string): string {
  return SCENE_TYPE_COLORS[sceneType(slug)] ?? 'var(--text-muted)'
}

const dragIndex = ref<number | null>(null)
const dropSlot = ref<number | null>(null)

function onDragStart(i: number, e: DragEvent) {
  dragIndex.value = i
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(i))
  }
}

function onSlotDragOver(slot: number, e: DragEvent) {
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  if (dragIndex.value === null) return
  if (slot === dragIndex.value || slot === dragIndex.value + 1) {
    dropSlot.value = null
    return
  }
  dropSlot.value = slot
}

function onSlotDragLeave() {
  dropSlot.value = null
}

async function onSlotDrop(slot: number) {
  const from = dragIndex.value
  if (from === null) return
  if (slot === from || slot === from + 1) {
    dragIndex.value = null
    dropSlot.value = null
    return
  }
  const ids = blocks.value.map(b => b.id)
  const [moved] = ids.splice(from, 1)
  const insertAt = slot > from ? slot - 1 : slot
  ids.splice(insertAt, 0, moved)
  await reorder(ids)
  dragIndex.value = null
  dropSlot.value = null
}

function onDragEnd() {
  dragIndex.value = null
  dropSlot.value = null
}
</script>

<template>
  <div class="flow-builder">
    <!-- Empty state -->
    <div v-if="blocks.length === 0" class="empty-state">
      <p class="empty-text">No scenes planned yet. Build your session flow.</p>
      <div class="empty-actions">
        <button class="empty-action-btn" @click="openSceneBrowser(0, 'scene')"><Clapperboard :size="14" /> Add Scene</button>
        <button class="empty-action-btn secondary" @click="addNoteBlock(0)"><FileText :size="14" /> Add Note</button>
        <button class="empty-action-btn secondary" @click="openSceneBrowser(0, 'backup')"><ArrowRightCircle :size="14" /> Add Backup</button>
      </div>
    </div>

    <!-- Insert point at top (when blocks exist) -->
    <div
      v-if="blocks.length > 0"
      class="insert-point"
      :class="{ 'drop-active': dropSlot === 0 }"
      @dragover="onSlotDragOver(0, $event)"
      @dragleave="onSlotDragLeave"
      @drop="onSlotDrop(0)"
    >
      <button class="insert-btn" @click="showPicker(-1)">
        <Plus :size="12" />
      </button>
      <Transition name="fade">
        <div v-if="showPickerAt === -1" class="type-picker">
          <button class="picker-item" @click="openSceneBrowser(0, 'scene')"><Clapperboard :size="13" /> Scene</button>
          <button class="picker-item" @click="addNoteBlock(0)"><FileText :size="13" /> Note</button>
          <button class="picker-item" @click="openSceneBrowser(0, 'backup')"><ArrowRightCircle :size="13" /> Backup</button>
        </div>
      </Transition>
    </div>

    <div v-for="(block, i) in blocks" :key="block.id" class="flow-item">
      <div
        class="flow-block"
        :class="{
          'block-scene': block.blockType === 'scene',
          'block-backup': block.blockType === 'backup',
          'block-note': block.blockType === 'note',
          'block-dragging': dragIndex === i,
        }"
        draggable="true"
        @dragstart="onDragStart(i, $event)"
        @dragend="onDragEnd"
      >
        <div class="block-handle"><GripVertical :size="14" /></div>

        <div class="block-body">
          <template v-if="block.blockType === 'note'">
            <div v-if="editingNoteId === block.id" class="note-edit">
              <textarea
                v-model="editNoteText"
                class="note-textarea"
                rows="2"
                @keydown.enter.ctrl="saveNote(block.id)"
                @keydown.escape="editingNoteId = null"
              />
              <div class="note-edit-actions">
                <button class="save-btn" @click="saveNote(block.id)">Save</button>
                <button class="cancel-btn" @click="editingNoteId = null">Cancel</button>
              </div>
            </div>
            <div v-else class="note-display" @click="startEditNote(block)">
              {{ block.content }}
            </div>
          </template>

          <template v-else>
            <div class="scene-block-info">
              <span v-if="sceneType(block.sceneSlug!)" class="scene-type-label" :style="{ color: typeColor(block.sceneSlug!) }">
                {{ sceneType(block.sceneSlug!) }}
              </span>
              <span v-if="block.blockType === 'backup'" class="backup-tag">Backup</span>
            </div>
            <NuxtLink :to="`/world/scene/${block.sceneSlug}`" class="scene-name-link" @click.stop>
              {{ sceneName(block.sceneSlug!) }}
            </NuxtLink>
          </template>
        </div>

        <button class="delete-btn" @click="removeBlock(block.id)">
          <Trash2 :size="13" />
        </button>
      </div>

      <!-- Insert point after each block -->
      <div
        class="insert-point"
        :class="{ 'drop-active': dropSlot === i + 1 }"
        @dragover="onSlotDragOver(i + 1, $event)"
        @dragleave="onSlotDragLeave"
        @drop="onSlotDrop(i + 1)"
      >
        <button class="insert-btn" @click="showPicker(i)">
          <Plus :size="12" />
        </button>
        <Transition name="fade">
          <div v-if="showPickerAt === i" class="type-picker">
            <button class="picker-item" @click="openSceneBrowser(i + 1, 'scene')"><Clapperboard :size="13" /> Scene</button>
            <button class="picker-item" @click="addNoteBlock(i + 1)"><FileText :size="13" /> Note</button>
            <button class="picker-item" @click="openSceneBrowser(i + 1, 'backup')"><ArrowRightCircle :size="13" /> Backup</button>
          </div>
        </Transition>
      </div>
    </div>

    <SceneBrowser
      :visible="browserVisible"
      :session-id="sessionId"
      :existing-slugs="new Set(blocks.filter(b => b.sceneSlug).map(b => b.sceneSlug!))"
      @close="browserVisible = false"
      @pull="(slug: string) => pullScene(slug)"
    />
  </div>
</template>

<style scoped>
.flow-builder { display: flex; flex-direction: column; }

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 24px 16px;
  border: 1px dashed var(--border);
  border-radius: var(--radius-md);
}
.empty-text { font-size: 13px; color: var(--text-muted); margin: 0; }
.empty-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.empty-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 13px;
  padding: 7px 14px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: background var(--transition-fast);
}
.empty-action-btn:hover { background: var(--accent-hover-bg); }
.empty-action-btn.secondary {
  background: none;
  border-color: var(--border);
  color: var(--text-secondary);
}
.empty-action-btn.secondary:hover { border-color: var(--accent); color: var(--accent); }

.insert-point {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 0;
  position: relative;
}

.insert-btn {
  background: none;
  border: 1px dashed var(--border);
  color: var(--text-muted);
  width: 28px;
  height: 28px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color var(--transition-fast), color var(--transition-fast), background var(--transition-fast);
}
.insert-btn:hover { border-color: var(--accent); color: var(--accent); background: var(--accent-bg); }

.type-picker {
  position: absolute;
  top: calc(100% - 4px);
  left: 50%;
  transform: translateX(-50%);
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-overlay);
  z-index: 100;
  display: flex;
  flex-direction: column;
  min-width: 140px;
  overflow: hidden;
}
.picker-item {
  display: flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 13px;
  padding: 8px 14px;
  cursor: pointer;
  text-align: left;
}
.picker-item:hover { background: var(--bg-tertiary); color: var(--text-primary); }

.flow-item { display: flex; flex-direction: column; }

.flow-block {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  transition: border-color var(--transition-fast);
}
.flow-block:hover { border-color: var(--border-hover); }
.block-scene { border-left: 3px solid var(--accent); }
.block-backup { border-style: dashed; }
.block-note { border-left: 3px solid var(--accent); }

.block-dragging { opacity: 0.4; }

.insert-point.drop-active {
  padding: 6px 0;
}
.insert-point.drop-active::before {
  content: '';
  display: block;
  height: 2px;
  background: var(--accent);
  border-radius: 1px;
  width: 100%;
}

.block-handle { color: var(--text-muted); cursor: grab; padding-top: 2px; }

.block-body { flex: 1; min-width: 0; }

.scene-block-info { display: flex; align-items: center; gap: 6px; }
.scene-type-label {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1.5px;
}
.backup-tag {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--text-muted);
  background: var(--bg-tertiary);
  padding: 1px 6px;
  border-radius: 3px;
}

.scene-name-link {
  font-family: var(--font-display);
  font-size: 14px;
  color: var(--text-primary);
  text-decoration: none;
  display: block;
  margin-top: 2px;
}
.scene-name-link:hover { color: var(--accent); }

.note-display {
  font-size: 13px;
  color: var(--text-secondary);
  cursor: text;
  line-height: 1.5;
}

.note-edit { display: flex; flex-direction: column; gap: 6px; }
.note-textarea {
  width: 100%;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12px;
  padding: 6px 8px;
  resize: none;
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
}
.note-textarea:focus { border-color: var(--accent); }
.note-edit-actions { display: flex; gap: 6px; }
.save-btn {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 11px;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.cancel-btn {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 11px;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.delete-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 3px;
  border-radius: var(--radius-sm);
  flex-shrink: 0;
}
.delete-btn:hover { color: var(--red); }

.fade-enter-active, .fade-leave-active { transition: opacity 0.1s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
