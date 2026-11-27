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
      <h3 class="ui-section-heading editor-section-title">Beats</h3>

      <!-- Top beats (no anchor) -->
      <div class="anchor-group">
        <div class="ui-label anchor-label">Top of scene</div>
        <div v-for="beat in beatsForAnchor(null)" :key="beat.id" class="beat-item ui-divider">
          <div class="beat-item-header">
            <GripVertical :size="12" class="drag-handle" />
            <span class="beat-text">{{ beat.description }}</span>
            <button class="icon-btn" aria-label="Edit beat" @click="startEdit(beat)"><Edit2 :size="12" /></button>
            <button class="icon-btn danger" aria-label="Delete beat" @click="removeBeat(beat.id)"><Trash2 :size="12" /></button>
          </div>
          <div v-if="(beatOutcomes[beat.id] ?? []).length" class="beat-outcomes-preview">
            <span v-for="o in beatOutcomes[beat.id]" :key="o.id" class="ui-chip outcome-preview-tag">{{ o.description }}</span>
          </div>
          <div class="beat-outcome-add">
            <input :value="outcomeInputs[beat.id] ?? ''" class="ui-underline-input outcome-input" placeholder="Add outcome…" @input="e => outcomeInputs[beat.id] = (e.target as HTMLInputElement).value" @keydown.enter="addOutcome(beat.id)" />
          </div>
        </div>
        <div class="add-beat-row">
          <input :value="newDescInputs['__top__'] ?? ''" class="ui-underline-input add-beat-input" placeholder="New beat…" @input="e => newDescInputs['__top__'] = (e.target as HTMLInputElement).value" @keydown.enter="addBeat(null)" />
          <button class="ui-text-btn add-beat-btn" aria-label="Add beat" @click="addBeat(null)"><Plus :size="12" /> Add</button>
        </div>
      </div>

      <!-- Beats per header -->
      <div v-for="header in headers" :key="header" class="anchor-group">
        <div class="ui-label anchor-label">After: {{ header }}</div>
        <div v-for="beat in beatsForAnchor(header)" :key="beat.id" class="beat-item ui-divider">
          <div class="beat-item-header">
            <GripVertical :size="12" class="drag-handle" />
            <span class="beat-text">{{ beat.description }}</span>
            <button class="icon-btn" aria-label="Edit beat" @click="startEdit(beat)"><Edit2 :size="12" /></button>
            <button class="icon-btn danger" aria-label="Delete beat" @click="removeBeat(beat.id)"><Trash2 :size="12" /></button>
          </div>
          <div v-if="(beatOutcomes[beat.id] ?? []).length" class="beat-outcomes-preview">
            <span v-for="o in beatOutcomes[beat.id]" :key="o.id" class="ui-chip outcome-preview-tag">{{ o.description }}</span>
          </div>
          <div class="beat-outcome-add">
            <input :value="outcomeInputs[beat.id] ?? ''" class="ui-underline-input outcome-input" placeholder="Add outcome…" @input="e => outcomeInputs[beat.id] = (e.target as HTMLInputElement).value" @keydown.enter="addOutcome(beat.id)" />
          </div>
        </div>
        <div class="add-beat-row">
          <input :value="newDescInputs[header] ?? ''" class="ui-underline-input add-beat-input" placeholder="New beat…" @input="e => newDescInputs[header] = (e.target as HTMLInputElement).value" @keydown.enter="addBeat(header)" />
          <button class="ui-text-btn add-beat-btn" aria-label="Add beat" @click="addBeat(header)"><Plus :size="12" /> Add</button>
        </div>
      </div>
    </div>

    <!-- Scene Outcomes -->
    <div class="editor-section">
      <h3 class="ui-section-heading editor-section-title">Scene outcomes</h3>
      <p class="ui-help editor-hint">Predefined outcomes for when this scene is deactivated during a session.</p>

      <ul v-if="sceneOutcomes.length" class="ui-list">
        <li v-for="outcome in sceneOutcomes" :key="outcome.id" class="ui-row outcome-item">
          <span class="outcome-item-title">{{ outcome.title }}</span>
          <span v-if="outcome.description" class="ui-row-meta outcome-item-desc">{{ outcome.description }}</span>
          <span class="ui-row-actions"><button class="icon-btn danger" aria-label="Delete outcome" @click="removeSceneOutcome(outcome.id)"><Trash2 :size="12" /></button></span>
        </li>
      </ul>

      <div v-if="addingOutcome" class="outcome-add-form">
        <input v-model="newSceneOutcomeTitle" class="ui-underline-input add-beat-input" placeholder="Outcome title…" />
        <input v-model="newSceneOutcomeDesc" class="ui-underline-input add-beat-input" placeholder="Description (optional)…" />
        <div class="outcome-add-actions">
          <button class="ui-btn-outline save-btn" @click="addSceneOutcomeEntry">Add</button>
          <button class="ui-text-btn cancel-btn" @click="addingOutcome = false">Cancel</button>
        </div>
      </div>
      <button v-else class="ui-text-btn add-outcome-btn" @click="addingOutcome = true">
        <Plus :size="12" /> Add Outcome
      </button>
    </div>

    <!-- Edit overlay -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="editingBeat" class="ui-dialog-backdrop edit-overlay" @click.self="editingBeat = null">
          <div class="ui-dialog narrow edit-panel" role="dialog" aria-modal="true" aria-label="Edit beat">
            <header class="ui-dialog-head"><h3 class="ui-dialog-title">Edit beat</h3></header>
            <label class="ui-label edit-label">Description</label>
            <textarea v-model="editingBeat.description" class="ui-writing edit-textarea" rows="3" />
            <label class="ui-label edit-label">Anchor</label>
            <select v-model="editingBeat.anchorHeader" class="ui-underline-input edit-select">
              <option :value="null">Top of scene</option>
              <option v-for="h in headers" :key="h" :value="h">After: {{ h }}</option>
            </select>
            <div class="ui-dialog-foot edit-actions">
              <button class="ui-text-btn cancel-btn" @click="editingBeat = null">Cancel</button>
              <button class="ui-btn-outline save-btn" @click="saveEdit">Save</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
/* open rows on a copper rule; shared looks live in assets/css/ui.css */
.beat-editor { display: flex; flex-direction: column; gap: 24px; }

.editor-section { display: flex; flex-direction: column; gap: 10px; }
.editor-section-title { margin: 0; }

.anchor-group { margin-top: 8px; padding-left: 14px; border-left: 1px solid var(--accent-line); }
.anchor-label { margin-bottom: 4px; }

.beat-item { padding: 8px 4px 10px; transition: background var(--transition-fast); }
.beat-item:hover { background: var(--accent-bg); }
.beat-item-header { display: flex; align-items: center; gap: 8px; }
.drag-handle { color: var(--text-muted); cursor: grab; flex-shrink: 0; }
.beat-text { flex: 1; font-size: 14px; color: var(--text-primary); }

.beat-outcomes-preview { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; padding-left: 20px; }
.outcome-preview-tag { font-size: 11px; }
.beat-outcome-add { margin-top: 2px; padding-left: 20px; }
.outcome-input { font-size: 12px; border-bottom-color: transparent; }
.outcome-input:hover { border-bottom-color: var(--border); }
.outcome-input:focus { border-bottom-color: var(--accent); }

.icon-btn { display: inline-flex; padding: 0; background: none; border: none; color: var(--text-muted); cursor: pointer; flex-shrink: 0; }
.icon-btn:hover { color: var(--accent); }
.icon-btn.danger:hover { color: var(--red); }

.add-beat-row { display: flex; align-items: center; gap: 12px; margin-top: 6px; }
.add-beat-input { flex: 1; font-size: 13px; }
.add-beat-btn { color: var(--accent); }

.outcome-item { align-items: baseline; }
.outcome-item-title { font-size: 14px; color: var(--text-primary); }

.outcome-add-form { display: flex; flex-direction: column; gap: 10px; }
.outcome-add-actions { display: flex; align-items: center; gap: 16px; margin-top: 4px; }
.add-outcome-btn { align-self: flex-start; }
.add-outcome-btn:hover { color: var(--accent); }

.edit-panel { display: flex; flex-direction: column; gap: 10px; }
.edit-label { margin-top: 4px; }
.edit-textarea { min-height: 90px; font-size: 15px; }
.edit-select { cursor: pointer; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
