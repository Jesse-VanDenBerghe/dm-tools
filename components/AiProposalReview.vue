<script setup lang="ts">
import { ArrowLeft, Check, X, Eye, Pencil, GitCompareArrows } from '@lucide/vue'
import { diffLines } from 'diff'

const { state, closeProposalReview, notifyDataChanged } = useAiChat()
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
const bodyViewMode = ref<'diff' | 'view' | 'edit'>('diff')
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

const bodyDiffParts = computed(() => {
  if (!bodyChange.value) return []
  const oldText = String(bodyChange.value.old ?? '')
  const newText = editedValues.value.get('body') ?? String(bodyChange.value.new ?? '')
  return diffLines(oldText, newText)
})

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
  notifyDataChanged()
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
    <!-- TOPBAR -->
    <div class="overlay-topbar">
      <button class="overlay-back" @click="closeProposalReview">
        <ArrowLeft :size="14" /> Back to chat
      </button>
      <div class="overlay-center">
        <span class="overlay-badge" :style="{ color: entityColor.color, background: entityColor.bg }">
          {{ proposal.entityType }}
        </span>
        <span class="overlay-entity">{{ entityName }}</span>
      </div>
      <div class="overlay-actions">
        <button class="btn-reject-all" @click="rejectAll">Reject All</button>
        <button class="btn-apply" @click="apply">
          Apply {{ acceptedCount }} of {{ totalItems }} Changes
        </button>
      </div>
      <div class="topbar-divider" />
    </div>

    <!-- SCROLLABLE CONTENT -->
    <div class="overlay-scroll">
      <div class="overlay-column">

        <!-- REASONING -->
        <div v-if="proposal.reasoning" class="overlay-reasoning">
          <div class="section-label">Quill's Reasoning</div>
          <div class="reasoning-text">{{ proposal.reasoning }}</div>
        </div>
        <div class="section-divider" />

        <!-- FRONTMATTER CHANGES -->
        <div class="section-label">Frontmatter Changes</div>

        <div v-for="c in fieldChanges" :key="c.field" class="field-row">
          <div class="field-row-header">
            <span class="field-name">{{ c.field }}</span>
            <div class="field-actions">
              <button
                class="field-btn accept"
                :class="{ active: decisions.get(c.field)?.decision === 'accepted' }"
                @click="toggleDecision(c.field, 'accepted')"
              ><Check :size="12" /></button>
              <button
                class="field-btn reject"
                :class="{ active: decisions.get(c.field)?.decision === 'rejected' }"
                @click="toggleDecision(c.field, 'rejected')"
              ><X :size="12" /></button>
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

        <!-- IMAGE ATTACHMENT -->
        <div v-if="attachImage" class="field-row">
          <div class="field-row-header">
            <span class="field-name">Attach image</span>
            <div class="field-actions">
              <button
                class="field-btn accept"
                :class="{ active: imageDecision === 'accepted' }"
                @click="imageDecision = 'accepted'"
              ><Check :size="12" /></button>
              <button
                class="field-btn reject"
                :class="{ active: imageDecision === 'rejected' }"
                @click="imageDecision = 'rejected'"
              ><X :size="12" /></button>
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

        <!-- BODY CONTENT -->
        <div class="section-divider" />

        <div class="body-header">
          <span class="section-label" style="margin-bottom: 0;">Body Content</span>
          <div v-if="bodyChange" class="body-header-actions">
            <div class="body-toggle">
              <button
                class="body-toggle-btn"
                :class="{ active: bodyViewMode === 'diff' }"
                @click="bodyViewMode = 'diff'"
              ><GitCompareArrows :size="12" /> Diff</button>
              <button
                class="body-toggle-btn"
                :class="{ active: bodyViewMode === 'view' }"
                @click="bodyViewMode = 'view'"
              ><Eye :size="12" /> View</button>
              <button
                class="body-toggle-btn"
                :class="{ active: bodyViewMode === 'edit' }"
                @click="bodyViewMode = 'edit'"
              ><Pencil :size="12" /> Edit</button>
            </div>
            <div class="toggle-separator" />
            <div class="field-actions">
              <button
                class="field-btn accept"
                :class="{ active: decisions.get('body')?.decision === 'accepted' }"
                @click="toggleDecision('body', 'accepted')"
              ><Check :size="12" /></button>
              <button
                class="field-btn reject"
                :class="{ active: decisions.get('body')?.decision === 'rejected' }"
                @click="toggleDecision('body', 'rejected')"
              ><X :size="12" /></button>
            </div>
          </div>
        </div>

        <!-- Diff view -->
        <div v-if="bodyChange && bodyViewMode === 'diff'"
          class="body-diff"
          :class="{ rejected: decisions.get('body')?.decision === 'rejected' }"
        >
          <div
            v-for="(part, i) in bodyDiffParts"
            :key="i"
            class="diff-block"
            :class="{ 'diff-added': part.added, 'diff-removed': part.removed }"
          ><WikilinkBody :text="part.value" /></div>
        </div>

        <!-- View mode -->
        <div v-else-if="bodyChange && bodyViewMode === 'view'"
          class="body-preview"
          :class="{ rejected: decisions.get('body')?.decision === 'rejected' }"
        >
          <WikilinkBody :text="editedValues.get('body') || ''" />
        </div>

        <!-- Edit mode -->
        <textarea
          v-else-if="bodyChange && bodyViewMode === 'edit'"
          :value="editedValues.get('body')"
          class="body-editor"
          :class="{ rejected: decisions.get('body')?.decision === 'rejected' }"
          @input="onFieldInput('body', $event)"
        />

        <div v-else class="body-empty">No body changes proposed</div>

        <!-- Status bar -->
        <div v-if="bodyChange" class="body-status-bar">
          <div class="status-divider" />
          <span class="status-text">
            {{ bodyViewMode === 'diff' ? 'Showing changes between original and proposed body' : bodyViewMode === 'view' ? 'Rendered preview -- switch to Edit to modify' : 'Editable -- make any changes before accepting' }}
          </span>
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

/* Topbar */
.overlay-topbar {
  padding: 16px 32px; position: relative;
  display: flex; align-items: center;
}
.overlay-back {
  background: none; border: none;
  color: var(--text-muted); font-size: 11px;
  cursor: pointer; display: flex; align-items: center; gap: 4px;
  transition: color var(--transition-fast);
}
.overlay-back:hover { color: var(--accent); }
.overlay-center {
  flex: 1; display: flex; align-items: center; justify-content: center; gap: 10px;
}
.overlay-badge {
  font-size: 9px; font-weight: 600; text-transform: uppercase;
  letter-spacing: 0.5px; padding: 2px 8px; border-radius: 4px;
}
.overlay-entity {
  font-family: var(--font-display);
  font-size: 16px; color: var(--text-primary);
}
.overlay-actions { display: flex; gap: 12px; align-items: center; }
.btn-reject-all {
  background: none; border: none;
  color: var(--text-muted); font-size: 11px; cursor: pointer;
  transition: color var(--transition-fast);
}
.btn-reject-all:hover { color: var(--red); }
.btn-apply {
  background: var(--accent); color: var(--bg-primary); border: none;
  border-radius: 6px; padding: 7px 18px; font-size: 11px; font-weight: 600; cursor: pointer;
  transition: background var(--transition-fast);
}
.btn-apply:hover { background: var(--accent-hover); }
.topbar-divider {
  position: absolute; bottom: 0; left: 10%; right: 10%;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.35), transparent);
}

/* Scrollable content */
.overlay-scroll {
  flex: 1; overflow-y: auto; display: flex; justify-content: center;
}
.overlay-column {
  width: 100%; padding: 24px 64px;
}

/* Section labels and dividers */
.section-label {
  font-family: var(--font-display);
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 1.5px; color: var(--accent);
  margin-bottom: 14px;
}
.section-divider {
  height: 1px; margin: 24px 0;
  background: linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.2), transparent);
}

/* Reasoning */
.overlay-reasoning { margin-bottom: 0; }
.reasoning-text {
  font-size: 12px; color: var(--text-secondary);
  font-style: italic; line-height: 1.7;
}

/* Frontmatter fields */
.field-row {
  padding: 12px 0;
  border-bottom: 1px solid rgba(208, 152, 92, 0.08);
}
.field-row-header {
  display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;
}
.field-name {
  font-family: var(--font-display);
  font-size: 12px; color: var(--text-primary);
}
.field-actions { display: flex; gap: 3px; }
.field-btn {
  width: 22px; height: 22px; border-radius: 5px;
  border: 1px solid var(--border); background: none;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer; color: var(--text-muted);
  transition: all 0.15s;
}
.field-btn.accept:hover, .field-btn.accept.active {
  color: var(--green); border-color: var(--green); background: var(--green-bg);
}
.field-btn.reject:hover, .field-btn.reject.active {
  color: var(--red); border-color: var(--red); background: var(--red-bg);
}
.field-old {
  font-size: 12px; color: var(--red); text-decoration: line-through; opacity: 0.6;
  margin-bottom: 4px; padding: 4px 10px;
  background: rgba(192, 64, 64, 0.06);
  border-left: 3px solid rgba(192, 64, 64, 0.35);
}
.field-old.empty {
  text-decoration: none; color: var(--text-muted); font-style: italic;
  background: none; border-left: none;
}
.field-new {
  font-size: 12px; width: 100%; padding: 4px 10px;
  background: rgba(58, 122, 74, 0.07);
  border: none;
  border-left: 3px solid rgba(58, 122, 74, 0.45);
  color: var(--green); resize: vertical; font-family: inherit;
}
.field-new:focus { outline: none; }
.field-new.rejected { opacity: 0.4; text-decoration: line-through; color: var(--text-muted); }
.field-edit-hint {
  font-size: 10px; color: var(--text-muted); margin-top: 4px; font-style: italic;
}

/* Image attachment */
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

/* Body header */
.body-header {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 16px;
}
.body-header-actions { display: flex; align-items: center; gap: 8px; }
.body-toggle { display: flex; gap: 4px; }
.body-toggle-btn {
  background: none; border: none; border-radius: 4px;
  padding: 3px 10px; font-size: 10px; color: var(--text-muted);
  cursor: pointer; display: flex; align-items: center; gap: 4px;
  transition: all 0.15s;
}
.body-toggle-btn:hover { color: var(--text-secondary); }
.body-toggle-btn.active {
  background: rgba(208, 152, 92, 0.12); color: var(--accent);
}
.toggle-separator {
  width: 1px; height: 14px; background: var(--border);
}

/* Body diff */
.body-diff {
  font-size: 12px; line-height: 1.8; color: var(--text-secondary);
}
.body-diff.rejected { opacity: 0.4; }
.diff-block.diff-added {
  background: rgba(58, 122, 74, 0.07);
  border-left: 3px solid rgba(58, 122, 74, 0.45);
  padding: 8px 16px; margin-bottom: 6px;
  border-radius: 0 6px 6px 0;
}
.diff-block.diff-added :deep(*) { color: var(--green); }
.diff-block.diff-removed {
  background: rgba(192, 64, 64, 0.06);
  border-left: 3px solid rgba(192, 64, 64, 0.35);
  padding: 8px 16px; margin-bottom: 6px;
  border-radius: 0 6px 6px 0;
  text-decoration: line-through; opacity: 0.65;
}
.diff-block.diff-removed :deep(*) { color: var(--red); }
.diff-block :deep(h2) {
  font-family: var(--font-display);
  font-size: 15px; font-weight: 400; margin: 8px 0 4px;
}
.diff-block :deep(h3) {
  font-family: var(--font-display);
  font-size: 14px; font-weight: 400; margin: 6px 0 4px;
}
.diff-block :deep(p) { margin: 4px 0; }
.diff-block :deep(blockquote) {
  border-left: 2px solid rgba(208, 152, 92, 0.3);
  margin: 4px 0; padding: 2px 12px; font-style: italic;
}

/* Body view */
.body-preview {
  font-size: 12px; line-height: 1.8; color: var(--text-primary);
}
.body-preview.rejected { opacity: 0.4; }
.body-preview :deep(h2) {
  font-family: var(--font-display);
  font-size: 15px; font-weight: 400; color: var(--accent);
  margin: 18px 0 8px; padding-bottom: 6px; position: relative;
}
.body-preview :deep(h2)::after {
  content: ''; position: absolute; bottom: 0; left: 0; right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 50%);
}
.body-preview :deep(h3) {
  font-family: var(--font-display);
  font-size: 14px; font-weight: 400; color: var(--accent); opacity: 0.8;
  margin: 14px 0 6px;
}
.body-preview :deep(blockquote) {
  border-left: 2px solid rgba(208, 152, 92, 0.3);
  margin: 8px 0; padding: 3px 12px;
  color: var(--text-secondary); font-style: italic;
}

/* Body editor */
.body-editor {
  width: 100%; min-height: 300px;
  padding: 16px; font-size: 12px; line-height: 1.8;
  color: var(--text-primary); background: transparent;
  border: 1px solid rgba(208, 152, 92, 0.15);
  border-radius: 8px; resize: vertical; font-family: inherit;
}
.body-editor:focus {
  border-color: var(--accent); outline: none;
  box-shadow: 0 0 0 2px rgba(208, 152, 92, 0.1);
}
.body-editor.rejected { opacity: 0.4; }

.body-empty {
  color: var(--text-muted); font-size: 13px;
  font-family: var(--font-display);
  padding: 40px 0; text-align: center;
}

/* Status bar */
.body-status-bar {
  margin-top: 20px; position: relative; padding-top: 12px;
}
.status-divider {
  position: absolute; top: 0; left: 0; right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 60%);
}
.status-text {
  font-size: 10px; color: var(--text-muted); font-style: italic;
}
</style>
