<script setup lang="ts">
import { Plus, GripVertical, Trash2, FileText, Clapperboard, ArrowRightCircle } from '@lucide/vue'
import type { SessionFlowBlock } from '~/server/utils/db'
import type { VaultScene } from '~/types/entities'
import { SCENE_TYPE_COLORS } from '~/types/entities'

const props = defineProps<{
  sessionId: number
}>()

const api = useApi()
const injected = inject<ReturnType<typeof useSessionFlow>>('sessionFlow', null)
const { blocks, addBlock, updateBlock, deleteBlock, reorder, refresh } = injected ?? useSessionFlow(props.sessionId)

const showPickerAt = ref<number | null>(null)
const editingNoteId = ref<number | null>(null)
const editNoteText = ref('')
const browserVisible = ref(false)
const addingAtIndex = ref(0)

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

function dismissPickerOnClick(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (showPickerAt.value !== null && !target.closest('.type-picker') && !target.closest('.insert-point')) {
    showPickerAt.value = null
  }
}

function dismissPickerOnKey(e: KeyboardEvent) {
  if (e.key === 'Escape') showPickerAt.value = null
}

onMounted(async () => {
  document.addEventListener('click', dismissPickerOnClick)
  document.addEventListener('keydown', dismissPickerOnKey)
  await refresh()
  await loadSceneData()
})

onUnmounted(() => {
  document.removeEventListener('click', dismissPickerOnClick)
  document.removeEventListener('keydown', dismissPickerOnKey)
})

watch(() => blocks.value.length, () => loadSceneData())

function sceneName(slug: string): string {
  return String(sceneDataMap.value[slug]?.data?.name ?? slug)
}

function showPicker(index: number) {
  showPickerAt.value = showPickerAt.value === index ? null : index
}

async function addNoteBlock(index: number) {
  const added = await addBlock({ blockType: 'note', content: '', sortOrder: index })
  const ids = blocks.value.filter(b => b.id !== added.id).map(b => b.id)
  ids.splice(index, 0, added.id)
  await reorder(ids)
  showPickerAt.value = null
  const block = blocks.value.find(b => b.id === added.id)
  if (block) startEditNote(block)
}

function openSceneBrowser(index: number, _type: 'scene' | 'backup') {
  addingAtIndex.value = index
  browserVisible.value = true
  showPickerAt.value = null
}

// The browser stays open so several scenes can be added in a row; each lands after the previous pick.
const pulling = new Set<string>()
async function pullScene(slug: string, role: 'target' | 'backup') {
  if (pulling.has(slug)) return
  pulling.add(slug)
  try {
    const at = addingAtIndex.value
    const added = await addBlock({ blockType: role === 'backup' ? 'backup' : 'scene', sceneSlug: slug, sortOrder: at })
    const ids = blocks.value.filter(b => b.id !== added.id).map(b => b.id)
    ids.splice(at, 0, added.id)
    await reorder(ids)
    addingAtIndex.value = at + 1
  } finally {
    pulling.delete(slug)
  }
}

function startEditNote(block: SessionFlowBlock) {
  editingNoteId.value = block.id
  editNoteText.value = block.content ?? ''
  nextTick(() => {
    document.querySelector<HTMLTextAreaElement>('.note-textarea')?.focus()
  })
}

async function saveNote(id: number) {
  await updateBlock(id, { content: editNoteText.value })
  editingNoteId.value = null
}

async function removeBlock(id: number) {
  await deleteBlock(id)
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
      <span class="empty-prompt">Plan your session</span>
      <button class="empty-primary" @click="openSceneBrowser(0, 'scene')"><Clapperboard :size="14" /> Add a scene</button>
      <span class="empty-alt">
        or start with a
        <button class="empty-link" @click="addNoteBlock(0)">note</button>
      </span>
    </div>

    <!-- Insert point at top (when blocks exist) -->
    <div
      v-if="blocks.length > 0"
      class="insert-point"
      :class="{ 'drop-active': dropSlot === 0 }"
      @click="showPicker(-1)"
      @dragover="onSlotDragOver(0, $event)"
      @dragleave="onSlotDragLeave"
      @drop="onSlotDrop(0)"
    >
      <span class="insert-icon"><Plus :size="12" /></span>
      <Transition name="fade">
        <div v-if="showPickerAt === -1" class="type-picker" @click.stop>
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
        :style="block.sceneSlug && block.blockType === 'scene' ? { borderLeftColor: typeColor(block.sceneSlug) } : undefined"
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
                placeholder="Write a note..."
                @keydown.enter.ctrl="saveNote(block.id)"
                @keydown.escape="editingNoteId = null"
              />
              <div class="note-edit-actions">
                <button class="save-btn" @click="saveNote(block.id)">Save</button>
                <button class="cancel-btn" @click="editingNoteId = null">Cancel</button>
              </div>
            </div>
            <div v-else class="note-display" :class="{ 'note-empty': !block.content }" @click="startEditNote(block)">
              {{ block.content || 'Click to add a note...' }}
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
        @click="showPicker(i)"
        @dragover="onSlotDragOver(i + 1, $event)"
        @dragleave="onSlotDragLeave"
        @drop="onSlotDrop(i + 1)"
      >
        <span class="insert-icon"><Plus :size="12" /></span>
        <Transition name="fade">
          <div v-if="showPickerAt === i" class="type-picker" @click.stop>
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
      @pull="pullScene"
    />
  </div>
</template>

<style scoped>
.flow-builder { display: flex; flex-direction: column; }

/* Empty state */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 32px 16px;
}
.empty-prompt {
  font-family: var(--font-display);
  font-size: 15px;
  color: var(--text-muted);
  letter-spacing: 0.3px;
}
.empty-primary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 13px;
  padding: 8px 18px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: background var(--transition-fast), border-color var(--transition-fast);
}
.empty-primary:hover { background: rgba(208, 152, 92, 0.15); border-color: var(--accent); }
.empty-alt {
  font-size: 12px;
  color: var(--text-muted);
}
.empty-link {
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 12px;
  padding: 0;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
  transition: color var(--transition-fast);
}
.empty-link:hover { color: var(--accent); }

/* Insert points - copper gradient focuses on center "+" */
.insert-point {
  position: relative;
  height: 24px;
  display: flex;
  align-items: center;
  cursor: pointer;
}
.insert-point::before,
.insert-point::after {
  content: '';
  position: absolute;
  top: 50%;
  height: 1px;
  opacity: 0;
  transition: opacity var(--transition-base);
  pointer-events: none;
}
.insert-point::before {
  left: 0;
  right: calc(50% + 14px);
  background: linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.45));
}
.insert-point::after {
  left: calc(50% + 14px);
  right: 0;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.45), transparent);
}
.insert-point:hover::before,
.insert-point:hover::after { opacity: 1; }

.insert-icon {
  position: relative;
  z-index: 1;
  margin: 0 auto;
  background: var(--bg-primary);
  color: var(--accent);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2px 10px;
  font-size: 11px;
  opacity: 0;
  transition: opacity var(--transition-base);
  pointer-events: none;
}
.insert-point:hover .insert-icon { opacity: 0.5; }
.insert-point:hover:active .insert-icon { opacity: 1; }

.type-picker {
  position: absolute;
  top: calc(100% - 2px);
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

/* Flow blocks */
.flow-item { display: flex; flex-direction: column; }

.flow-block {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 12px;
  border-left: 2px solid transparent;
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  transition: background var(--transition-base);
  position: relative;
}
.flow-block::after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 2px;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 60%);
  opacity: 0;
  transition: opacity var(--transition-base);
}
.flow-block:hover { background: rgba(208, 152, 92, 0.04); }
.flow-block:hover::after { opacity: 1; }

.block-scene { border-left-color: var(--accent); }
.block-backup {
  border-left-style: dashed;
  border-left-color: var(--text-muted);
}
.block-note { border-left-color: transparent; }

.block-dragging { opacity: 0.4; }

/* Drop target during drag */
.insert-point.drop-active::before,
.insert-point.drop-active::after {
  opacity: 1 !important;
  height: 2px;
  background: var(--accent) !important;
}

.block-handle {
  color: var(--accent);
  cursor: grab;
  padding-top: 2px;
  opacity: 0;
  transition: opacity var(--transition-base);
}
.flow-block:hover .block-handle { opacity: 0.5; }
.block-handle:hover { opacity: 1 !important; }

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
  padding-left: 22px;
}
.note-display.note-empty {
  color: var(--text-muted);
  font-style: italic;
}

.note-edit { display: flex; flex-direction: column; gap: 6px; padding-left: 22px; }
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
  opacity: 0;
  transition: opacity var(--transition-fast), color var(--transition-fast);
}
.flow-block:hover .delete-btn { opacity: 1; }
.delete-btn:hover { color: var(--red); }

.fade-enter-active, .fade-leave-active { transition: opacity 0.1s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
