<script setup lang="ts">
import { Plus, GripVertical, Trash2, Edit2 } from '@lucide/vue'
import type { SceneBeat, SceneBeatOutcome, SceneOutcome } from '~/server/utils/db'

const props = defineProps<{
  sceneSlug: string
  sceneBody: string
}>()

const {
  beats, beatOutcomes, sceneOutcomes,
  createBeat, updateBeat, deleteBeat,
  createBeatOutcome, deleteBeatOutcome,
  createSceneOutcome, deleteSceneOutcome,
  refresh,
} = useBeats(props.sceneSlug)

onMounted(() => refresh())

const headers = computed(() => {
  const h: string[] = []
  const regex = /^#{2,3}\s+(.+)$/gm
  let match
  while ((match = regex.exec(props.sceneBody)) !== null) {
    h.push(match[1].trim())
  }
  return h
})

const editingBeat = ref<SceneBeat | null>(null)
const newDescInputs = reactive<Record<string, string>>({})
const outcomeInputs = reactive<Record<number, string>>({})

const addingOutcome = ref(false)
const newSceneOutcomeTitle = ref('')
const newSceneOutcomeDesc = ref('')

async function addBeat(anchor: string | null) {
  const key = anchor ?? '__top__'
  if (!(newDescInputs[key] ?? '').trim()) return
  await createBeat({
    description: newDescInputs[key].trim(),
    anchorHeader: anchor,
    sortOrder: beats.value.filter(b => b.anchorHeader === anchor).length,
  })
  newDescInputs[key] = ''
}

async function removeBeat(id: number) {
  await deleteBeat(id)
}

function startEdit(beat: SceneBeat) {
  editingBeat.value = { ...beat }
}

async function saveEdit() {
  if (!editingBeat.value) return
  await updateBeat(editingBeat.value.id, {
    description: editingBeat.value.description,
    anchorHeader: editingBeat.value.anchorHeader,
  })
  editingBeat.value = null
}

async function addOutcome(beatId: number) {
  const text = (outcomeInputs[beatId] ?? '').trim()
  if (!text) return
  const outcomes = beatOutcomes.value[beatId] ?? []
  await createBeatOutcome(beatId, {
    description: text,
    sortOrder: outcomes.length,
  })
  outcomeInputs[beatId] = ''
}

async function addSceneOutcomeEntry() {
  if (!newSceneOutcomeTitle.value.trim()) return
  await createSceneOutcome({
    title: newSceneOutcomeTitle.value.trim(),
    description: newSceneOutcomeDesc.value.trim() || undefined,
    sortOrder: sceneOutcomes.value.length,
  })
  newSceneOutcomeTitle.value = ''
  newSceneOutcomeDesc.value = ''
  addingOutcome.value = false
}

async function removeSceneOutcome(id: number) {
  await deleteSceneOutcome(id)
}

function beatsForAnchor(anchor: string | null): SceneBeat[] {
  return beats.value.filter(b => b.anchorHeader === anchor)
}
</script>

<template>
  <div class="beat-editor">
    <div class="editor-section">
      <h3 class="editor-section-title">Beats</h3>

      <!-- Top beats (no anchor) -->
      <div class="anchor-group">
        <div class="anchor-label">Top of scene</div>
        <div v-for="beat in beatsForAnchor(null)" :key="beat.id" class="beat-item">
          <div class="beat-item-header">
            <GripVertical :size="12" class="drag-handle" />
            <span class="beat-text">{{ beat.description }}</span>
            <button class="icon-btn" @click="startEdit(beat)"><Edit2 :size="12" /></button>
            <button class="icon-btn danger" @click="removeBeat(beat.id)"><Trash2 :size="12" /></button>
          </div>
          <div v-if="(beatOutcomes[beat.id] ?? []).length" class="beat-outcomes-preview">
            <span v-for="o in beatOutcomes[beat.id]" :key="o.id" class="outcome-preview-tag">{{ o.description }}</span>
          </div>
          <div class="beat-outcome-add">
            <input :value="outcomeInputs[beat.id] ?? ''" class="outcome-input" placeholder="Add outcome..." @input="e => outcomeInputs[beat.id] = (e.target as HTMLInputElement).value" @keydown.enter="addOutcome(beat.id)" />
          </div>
        </div>
        <div class="add-beat-row">
          <input :value="newDescInputs['__top__'] ?? ''" class="add-beat-input" placeholder="New beat..." @input="e => newDescInputs['__top__'] = (e.target as HTMLInputElement).value" @keydown.enter="addBeat(null)" />
          <button class="add-beat-btn" @click="addBeat(null)"><Plus :size="12" /></button>
        </div>
      </div>

      <!-- Beats per header -->
      <div v-for="header in headers" :key="header" class="anchor-group">
        <div class="anchor-label">After: {{ header }}</div>
        <div v-for="beat in beatsForAnchor(header)" :key="beat.id" class="beat-item">
          <div class="beat-item-header">
            <GripVertical :size="12" class="drag-handle" />
            <span class="beat-text">{{ beat.description }}</span>
            <button class="icon-btn" @click="startEdit(beat)"><Edit2 :size="12" /></button>
            <button class="icon-btn danger" @click="removeBeat(beat.id)"><Trash2 :size="12" /></button>
          </div>
          <div v-if="(beatOutcomes[beat.id] ?? []).length" class="beat-outcomes-preview">
            <span v-for="o in beatOutcomes[beat.id]" :key="o.id" class="outcome-preview-tag">{{ o.description }}</span>
          </div>
          <div class="beat-outcome-add">
            <input :value="outcomeInputs[beat.id] ?? ''" class="outcome-input" placeholder="Add outcome..." @input="e => outcomeInputs[beat.id] = (e.target as HTMLInputElement).value" @keydown.enter="addOutcome(beat.id)" />
          </div>
        </div>
        <div class="add-beat-row">
          <input :value="newDescInputs[header] ?? ''" class="add-beat-input" placeholder="New beat..." @input="e => newDescInputs[header] = (e.target as HTMLInputElement).value" @keydown.enter="addBeat(header)" />
          <button class="add-beat-btn" @click="addBeat(header)"><Plus :size="12" /></button>
        </div>
      </div>
    </div>

    <!-- Scene Outcomes -->
    <div class="editor-section">
      <h3 class="editor-section-title">Scene Outcomes</h3>
      <p class="editor-hint">Predefined outcomes for when this scene is deactivated during a session.</p>

      <div v-for="outcome in sceneOutcomes" :key="outcome.id" class="outcome-item">
        <span class="outcome-item-title">{{ outcome.title }}</span>
        <span v-if="outcome.description" class="outcome-item-desc">{{ outcome.description }}</span>
        <button class="icon-btn danger" @click="removeSceneOutcome(outcome.id)"><Trash2 :size="12" /></button>
      </div>

      <div v-if="addingOutcome" class="outcome-add-form">
        <input v-model="newSceneOutcomeTitle" class="add-beat-input" placeholder="Outcome title..." />
        <input v-model="newSceneOutcomeDesc" class="add-beat-input" placeholder="Description (optional)..." />
        <div class="outcome-add-actions">
          <button class="save-btn" @click="addSceneOutcomeEntry">Add</button>
          <button class="cancel-btn" @click="addingOutcome = false">Cancel</button>
        </div>
      </div>
      <button v-else class="add-outcome-btn" @click="addingOutcome = true">
        <Plus :size="12" /> Add Outcome
      </button>
    </div>

    <!-- Edit overlay -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="editingBeat" class="edit-overlay" @click.self="editingBeat = null">
          <div class="edit-panel">
            <h3>Edit Beat</h3>
            <label class="edit-label">Description</label>
            <textarea v-model="editingBeat.description" class="edit-textarea" rows="3" />
            <label class="edit-label">Anchor</label>
            <select v-model="editingBeat.anchorHeader" class="edit-select">
              <option :value="null">Top of scene</option>
              <option v-for="h in headers" :key="h" :value="h">After: {{ h }}</option>
            </select>
            <div class="edit-actions">
              <button class="save-btn" @click="saveEdit">Save</button>
              <button class="cancel-btn" @click="editingBeat = null">Cancel</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.beat-editor { display: flex; flex-direction: column; gap: 24px; }

.editor-section { display: flex; flex-direction: column; gap: 10px; }
.editor-section-title { font-family: var(--font-display); font-size: 15px; color: var(--accent); margin: 0; }
.editor-hint { font-size: 12px; color: var(--text-muted); margin: 0; }

.anchor-group {
  border-left: 2px solid var(--accent-border);
  padding-left: 14px;
  margin-top: 8px;
}
.anchor-label { font-size: 11px; color: var(--text-muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; }

.beat-item {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  margin-bottom: 6px;
}
.beat-item-header { display: flex; align-items: center; gap: 6px; }
.drag-handle { color: var(--text-muted); cursor: grab; }
.beat-text { flex: 1; font-size: 13px; color: var(--text-primary); }

.beat-outcomes-preview { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; padding-left: 18px; }
.outcome-preview-tag {
  font-size: 11px;
  padding: 2px 8px;
  background: var(--bg-tertiary);
  border-radius: 3px;
  color: var(--text-muted);
}

.beat-outcome-add { margin-top: 4px; padding-left: 18px; }
.outcome-input {
  width: 100%;
  background: var(--bg-tertiary);
  border: 1px solid transparent;
  border-radius: 3px;
  color: var(--text-primary);
  font-size: 11px;
  padding: 4px 8px;
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
}
.outcome-input:focus { border-color: var(--accent); }

.icon-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 2px;
  border-radius: 3px;
}
.icon-btn:hover { color: var(--text-primary); }
.icon-btn.danger:hover { color: var(--red); }

.add-beat-row { display: flex; gap: 6px; margin-top: 4px; }
.add-beat-input {
  flex: 1;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12px;
  padding: 5px 8px;
  font-family: inherit;
  outline: none;
}
.add-beat-input:focus { border-color: var(--accent); }
.add-beat-btn {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: flex;
  align-items: center;
}

.outcome-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.outcome-item-title { font-size: 13px; color: var(--text-primary); flex: 1; }
.outcome-item-desc { font-size: 11px; color: var(--text-muted); }

.outcome-add-form { display: flex; flex-direction: column; gap: 6px; }
.outcome-add-actions { display: flex; gap: 6px; }
.save-btn {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 11px;
  padding: 4px 12px;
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

.add-outcome-btn {
  background: none;
  border: 1px dashed var(--border);
  color: var(--text-muted);
  font-size: 12px;
  padding: 8px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}
.add-outcome-btn:hover { border-color: var(--accent); color: var(--accent); }

.edit-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}
.edit-panel {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 20px;
  width: 400px;
  max-width: 90vw;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.edit-panel h3 { font-family: var(--font-display); font-size: 16px; color: var(--text-primary); margin: 0; }
.edit-label { font-size: 11px; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; }
.edit-textarea {
  width: 100%;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 13px;
  padding: 8px;
  font-family: inherit;
  resize: none;
  outline: none;
  box-sizing: border-box;
}
.edit-textarea:focus { border-color: var(--accent); }
.edit-select {
  width: 100%;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 13px;
  padding: 6px 8px;
  font-family: inherit;
  outline: none;
}
.edit-actions { display: flex; gap: 6px; margin-top: 4px; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
