<script setup lang="ts">
import { ArrowLeft, Check, X, Eye, Pencil } from '@lucide/vue'

const { state, closeProposalReview, notifyProposalApplied } = useAiChat()
const api = useApi()

interface Change {
  field: string
  old: unknown
  new: unknown
}

interface FieldDecision {
  field: string
  decision: 'accepted' | 'rejected'
  finalValue?: unknown
}

const proposal = ref<{
  id: number
  entityType: string
  slug: string
  changes: string
  reasoning: string
  status: string
  attachImage: string | null
} | null>(null)

const changes = ref<Change[]>([])
const entityName = computed(() => {
  const nameChange = changes.value.find(c => c.field === 'name')
  return nameChange ? String(nameChange.new) : proposal.value?.slug ?? ''
})
const decisions = ref<Map<string, FieldDecision>>(new Map())
const editedValues = ref<Map<string, string>>(new Map())
const bodyViewMode = ref<'edit' | 'view'>('view')
const imageDecision = ref<'accepted' | 'rejected'>('accepted')

watch(() => state.value.reviewingProposalId, async (id) => {
  if (!id) { proposal.value = null; return }
  proposal.value = await api.get(`/api/ai/proposals/${id}`)
  changes.value = JSON.parse(proposal.value!.changes)
  decisions.value = new Map()
  editedValues.value = new Map()
  imageDecision.value = 'accepted'
  for (const c of changes.value) {
    decisions.value.set(c.field, { field: c.field, decision: 'accepted' })
    editedValues.value.set(c.field, String(c.new ?? ''))
  }
}, { immediate: true })

function toggleDecision(field: string, decision: 'accepted' | 'rejected') {
  decisions.value.set(field, { field, decision })
  // Force reactivity -- Maps don't auto-trigger re-renders on .set()
  decisions.value = new Map(decisions.value)
}

const totalItems = computed(() => changes.value.length + (attachImage.value ? 1 : 0))

const acceptedCount = computed(() => {
  let count = Array.from(decisions.value.values()).filter(d => d.decision === 'accepted').length
  if (attachImage.value && imageDecision.value === 'accepted') count++
  return count
})

const fieldChanges = computed(() => changes.value.filter(c => c.field !== 'body'))
const bodyChange = computed(() => changes.value.find(c => c.field === 'body'))

const attachImage = computed(() => {
  if (!proposal.value?.attachImage) return null
  try {
    const parsed = JSON.parse(proposal.value.attachImage) as { sourceId: string; filename: string }
    return { ...parsed, url: `/api/ai/upload/${parsed.sourceId}` }
  } catch { return null }
})

const entityColor = useEntityColor(computed(() => proposal.value?.entityType ?? ''))

async function apply() {
  if (!proposal.value) return
  const resolvedDecisions: FieldDecision[] = []

  for (const c of changes.value) {
    const d = decisions.value.get(c.field)!
    const edited = editedValues.value.get(c.field)
    const finalValue = d.decision === 'accepted' && edited !== String(c.new ?? '')
      ? edited
      : undefined
    resolvedDecisions.push({ ...d, finalValue })
  }

  await api.put(`/api/ai/proposals/${proposal.value.id}`, {
    decisions: resolvedDecisions,
    acceptImage: attachImage.value ? imageDecision.value === 'accepted' : undefined,
  })
  await refreshNuxtData(`proposal-${proposal.value.id}`)
  notifyProposalApplied()
  closeProposalReview()
}

function rejectAll() {
  for (const c of changes.value) {
    decisions.value.set(c.field, { field: c.field, decision: 'rejected' })
  }
  decisions.value = new Map(decisions.value)
  imageDecision.value = 'rejected'
  apply()
}

function onFieldInput(field: string, event: Event) {
  editedValues.value.set(field, (event.target as HTMLTextAreaElement).value)
  editedValues.value = new Map(editedValues.value)
}
</script>

<template>
  <div v-if="proposal" class="overlay">
    <div class="overlay-topbar">
      <button class="overlay-back" @click="closeProposalReview">
        <ArrowLeft :size="14" /> Back to chat
      </button>
      <div class="overlay-title">
        <span class="overlay-badge" :style="{ color: entityColor.color, background: entityColor.bg }">
          {{ proposal.entityType }}
        </span>
        {{ entityName }}
      </div>
      <span v-if="proposal.status === 'pending'" class="overlay-status">Pending review</span>
      <div class="overlay-actions">
        <button class="btn-reject-all" @click="rejectAll">Reject All</button>
        <button class="btn-apply" @click="apply">
          Apply {{ acceptedCount }} of {{ totalItems }} Changes
        </button>
      </div>
    </div>

    <div v-if="proposal.reasoning" class="overlay-reasoning">
      <strong>Claude's reasoning</strong><br>
      {{ proposal.reasoning }}
    </div>

    <div class="overlay-content">
      <div class="fields-column">
        <div class="fields-header">Frontmatter Changes</div>
        <div v-for="c in fieldChanges" :key="c.field" class="field-row">
          <div class="field-row-header">
            <span class="field-name">{{ c.field }}</span>
            <div class="field-actions">
              <button
                class="field-btn accept"
                :class="{ active: decisions.get(c.field)?.decision === 'accepted' }"
                @click="toggleDecision(c.field, 'accepted')"
              ><Check :size="14" /></button>
              <button
                class="field-btn reject"
                :class="{ active: decisions.get(c.field)?.decision === 'rejected' }"
                @click="toggleDecision(c.field, 'rejected')"
              ><X :size="14" /></button>
            </div>
          </div>
          <div v-if="c.old" class="field-old">{{ c.old }}</div>
          <div v-else class="field-old empty">(empty)</div>
          <textarea
            :value="editedValues.get(c.field)"
            class="field-new"
            :class="{ rejected: decisions.get(c.field)?.decision === 'rejected' }"
            rows="2"
            @input="onFieldInput(c.field, $event)"
          />
          <div class="field-edit-hint">
            {{ decisions.get(c.field)?.decision === 'rejected' ? 'Rejected -- will keep original' : 'Click to edit before accepting' }}
          </div>
        </div>

        <div v-if="attachImage" class="field-row image-row">
          <div class="field-row-header">
            <span class="field-name">Attach image</span>
            <div class="field-actions">
              <button
                class="field-btn accept"
                :class="{ active: imageDecision === 'accepted' }"
                @click="imageDecision = 'accepted'"
              ><Check :size="14" /></button>
              <button
                class="field-btn reject"
                :class="{ active: imageDecision === 'rejected' }"
                @click="imageDecision = 'rejected'"
              ><X :size="14" /></button>
            </div>
          </div>
          <div class="image-change" :class="{ rejected: imageDecision === 'rejected' }">
            <a :href="attachImage.url" target="_blank">
              <img :src="attachImage.url" :alt="attachImage.filename" class="image-thumb" />
            </a>
            <span class="image-filename">{{ attachImage.filename }}</span>
          </div>
          <div class="field-edit-hint">
            {{ imageDecision === 'rejected' ? 'Rejected -- image will not be attached' : 'Image will be copied to entity folder' }}
          </div>
        </div>
      </div>

      <div class="body-column">
        <div class="body-header">
          <span>Body Content</span>
          <div v-if="bodyChange" class="body-header-actions">
            <div class="body-toggle">
              <button
                class="body-toggle-btn"
                :class="{ active: bodyViewMode === 'view' }"
                @click="bodyViewMode = 'view'"
              ><Eye :size="14" /> View</button>
              <button
                class="body-toggle-btn"
                :class="{ active: bodyViewMode === 'edit' }"
                @click="bodyViewMode = 'edit'"
              ><Pencil :size="14" /> Edit</button>
            </div>
            <div class="field-actions">
              <button
                class="field-btn accept"
                :class="{ active: decisions.get('body')?.decision === 'accepted' }"
                @click="toggleDecision('body', 'accepted')"
              ><Check :size="14" /></button>
              <button
                class="field-btn reject"
                :class="{ active: decisions.get('body')?.decision === 'rejected' }"
                @click="toggleDecision('body', 'rejected')"
              ><X :size="14" /></button>
            </div>
          </div>
        </div>
        <div v-if="bodyChange && bodyViewMode === 'view'"
          class="body-preview"
          :class="{ rejected: decisions.get('body')?.decision === 'rejected' }"
        >
          <WikilinkBody :text="editedValues.get('body') || ''" />
        </div>
        <textarea
          v-else-if="bodyChange"
          :value="editedValues.get('body')"
          class="body-editor"
          :class="{ rejected: decisions.get('body')?.decision === 'rejected' }"
          @input="onFieldInput('body', $event)"
        />
        <div v-else class="body-editor-empty">No body changes proposed</div>
        <div v-if="bodyChange" class="body-edit-bar">
          {{ bodyViewMode === 'view' ? 'Rendered preview -- switch to Edit to modify' : 'Editable -- make any changes before accepting' }}
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed; inset: 0; z-index: 100;
  background: var(--bg-primary); display: flex; flex-direction: column;
  animation: fadeIn 0.15s ease;
}
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
.overlay-topbar {
  padding: 14px 24px; border-bottom: 1px solid var(--border);
  display: flex; align-items: center; gap: 12px;
  background: var(--bg-secondary); flex-shrink: 0;
}
.overlay-back {
  background: none; border: 1px solid var(--border); border-radius: 6px;
  color: var(--text-secondary); padding: 6px 12px; font-size: 12px;
  cursor: pointer; display: flex; align-items: center; gap: 6px;
}
.overlay-back:hover { border-color: var(--accent); color: var(--accent); }
.overlay-title {
  font-weight: 600; font-size: 16px; flex: 1;
  display: flex; align-items: center; gap: 10px;
}
.overlay-badge {
  font-size: 10px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.5px; padding: 2px 8px; border-radius: 4px;
}
.overlay-status {
  font-size: 12px; color: var(--orange); font-weight: 600;
  padding: 4px 12px; background: var(--orange-bg); border-radius: 6px;
}
.overlay-actions { display: flex; gap: 8px; }
.btn-reject-all {
  background: none; border: 1px solid var(--border); border-radius: 6px;
  padding: 8px 16px; font-size: 13px; color: var(--text-secondary); cursor: pointer;
}
.btn-reject-all:hover { border-color: var(--red); color: var(--red); }
.btn-apply {
  background: var(--accent); color: var(--bg-primary); border: none;
  border-radius: var(--radius-md); padding: 8px 20px; font-size: 13px; font-weight: 600; cursor: pointer;
  transition: filter var(--transition-fast);
}
.btn-apply:hover { filter: brightness(1.15); }

.overlay-reasoning {
  padding: 14px 24px; background: var(--bg-secondary);
  border-bottom: 1px solid var(--border); font-size: 13px;
  color: var(--text-secondary); font-style: italic; line-height: 1.6; flex-shrink: 0;
}
.overlay-reasoning strong {
  color: var(--accent); font-style: normal; font-size: 11px;
  text-transform: uppercase; letter-spacing: 0.5px;
}

.overlay-content { flex: 1; display: flex; overflow: hidden; }

.fields-column {
  width: 420px; border-right: 1px solid var(--border);
  overflow-y: auto; flex-shrink: 0;
}
.fields-header {
  padding: 12px 20px; font-size: 12px; font-weight: 600;
  color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px;
  border-bottom: 1px solid var(--border); background: var(--bg-secondary);
}
.field-row { border-bottom: 1px solid var(--border); padding: 14px 20px; }
.field-row-header {
  display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;
}
.field-name { font-weight: 600; font-size: 13px; }
.field-actions { display: flex; gap: 4px; }
.field-btn {
  width: 28px; height: 28px; border-radius: 6px;
  border: 1px solid var(--border); background: var(--bg-tertiary);
  display: flex; align-items: center; justify-content: center;
  cursor: pointer; color: var(--text-muted); transition: all 0.15s;
}
.field-btn.accept:hover, .field-btn.accept.active { color: var(--green); border-color: var(--green); background: var(--green-bg); }
.field-btn.reject:hover, .field-btn.reject.active { color: var(--red); border-color: var(--red); background: var(--red-bg); }
.field-old {
  font-size: 12px; color: var(--red); text-decoration: line-through; opacity: 0.6;
  margin-bottom: 6px; padding: 6px 10px; background: var(--red-bg); border-radius: 4px;
}
.field-old.empty { text-decoration: none; color: var(--text-muted); font-style: italic; background: none; }
.field-new {
  font-size: 12px; width: 100%; padding: 6px 10px;
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: 4px;
  color: var(--green); resize: vertical; font-family: inherit;
}
.field-new.rejected { opacity: 0.4; text-decoration: line-through; color: var(--text-muted); }
.field-edit-hint { font-size: 10px; color: var(--text-muted); margin-top: 4px; font-style: italic; }

.image-change {
  display: flex; align-items: center; gap: 10px; margin-bottom: 4px;
  transition: opacity 0.15s;
}
.image-change.rejected { opacity: 0.4; }
.image-thumb {
  max-height: 80px; border-radius: 6px; border: 1px solid var(--border);
  cursor: pointer;
}
.image-thumb:hover { border-color: var(--accent); }
.image-filename { font-size: 12px; color: var(--text-secondary); }

.body-column { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.body-header {
  padding: 12px 20px; font-size: 12px; font-weight: 600;
  color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px;
  border-bottom: 1px solid var(--border); background: var(--bg-secondary);
  display: flex; align-items: center; justify-content: space-between;
}
.body-header-actions { display: flex; align-items: center; gap: 8px; }
.body-toggle { display: flex; gap: 2px; }
.body-toggle-btn {
  background: none; border: 1px solid var(--border); border-radius: 4px;
  padding: 4px 10px; font-size: 11px; color: var(--text-muted);
  cursor: pointer; display: flex; align-items: center; gap: 4px;
  transition: all 0.15s;
}
.body-toggle-btn:hover { border-color: var(--accent); color: var(--text-secondary); }
.body-toggle-btn.active {
  background: var(--accent); color: var(--bg-primary); border-color: var(--accent);
}
.body-preview {
  flex: 1; padding: 20px; font-size: 13px; line-height: 1.8;
  color: var(--text-primary); overflow-y: auto;
}
.body-preview.rejected { opacity: 0.4; }
.body-editor {
  flex: 1; padding: 20px; font-size: 13px; line-height: 1.8;
  color: var(--text-primary); background: var(--bg-primary);
  border: none; resize: none; font-family: inherit; width: 100%;
}
.body-editor:focus { outline: none; }
.body-editor.rejected { opacity: 0.4; }
.body-editor-empty {
  flex: 1; display: flex; align-items: center; justify-content: center;
  color: var(--text-muted); font-size: 13px;
}
.body-edit-bar {
  padding: 10px 20px; border-top: 1px solid var(--border);
  background: var(--bg-secondary); font-size: 12px; color: var(--text-muted); flex-shrink: 0;
}
</style>
