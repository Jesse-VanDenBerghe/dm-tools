<script setup lang="ts">
import { ArrowLeft, Check, X, Eye, Pencil, GitCompareArrows } from '@lucide/vue'
import { diffLines } from 'diff'
import { describeFeature, readEncounterActions } from '~/utils/encounterActions'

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
const { name: currentName, data: currentData } = useEntityName(computed(() => proposal.value?.entityType), computed(() => proposal.value?.slug))
// what the banner shows: the entity as it is in the vault, or the proposed fields for a new one; the name follows the proposal
const bannerData = computed<Record<string, unknown>>(() => {
  const proposed = Object.fromEntries(changes.value.filter(c => c.field !== 'body').map(c => [c.field, c.new]))
  return { ...(currentData.value ?? proposed), name: entityName.value }
})
const entityName = computed(() => {
  const nameChange = changes.value.find(c => c.field === 'name')
  return nameChange ? String(nameChange.new) : currentName.value || proposal.value?.slug || ''
})
// objects and lists of objects (stat block features) are edited as JSON; plain lists (tags) as "a, b, c"
const structured = (v: unknown) => typeof v === 'object' && v !== null && !(Array.isArray(v) && v.every(x => x === null || typeof x !== 'object'))
const display = (v: unknown) => structured(v) ? JSON.stringify(v, null, 2) : Array.isArray(v) ? v.join(', ') : String(v ?? '')
/** the edited text back in the proposed value's type; throws with a readable message */
function parseEdited(original: unknown, text: string): unknown {
  if (structured(original)) {
    try { return JSON.parse(text) } catch { throw new Error('is not valid JSON') }
  }
  if (typeof original === 'number') {
    const n = Number(text.trim())
    if (text.trim() === '' || !Number.isFinite(n)) throw new Error('must be a number')
    return n
  }
  if (typeof original === 'boolean') return text.trim() === 'true'
  if (Array.isArray(original)) return text.split(',').map(v => v.trim()).filter(Boolean)
  return text
}
// features as plain-English lines, like the stat block shows them
function featureLines(field: string, value: unknown): Array<{ name: string; lines: string[] }> | null {
  if (field !== 'actions') return null
  try { return readEncounterActions({ actions: value }).map(a => ({ name: a.name, lines: describeFeature(a, {}) })) } catch { return null }
}
const applyError = ref('')
// the features as edited (falls back to the proposed value while the JSON is mid-edit)
function previewFeatures(c: Change) {
  if (c.field !== 'actions') return null
  let value: unknown = c.new
  try { value = JSON.parse(editedValues.value.get(c.field) ?? '') } catch { /* keep proposed */ }
  return featureLines(c.field, value) ?? featureLines(c.field, c.new)
}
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
    editedValues.value.set(c.field, display(c.new))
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
  applyError.value = ''
  const resolvedDecisions: FieldDecision[] = []

  for (const c of changes.value) {
    const d = decisions.value.get(c.field)!
    const edited = editedValues.value.get(c.field)
    const changed = d.decision === 'accepted' && edited !== undefined && edited !== display(c.new)
    let finalValue: unknown
    try { finalValue = changed ? parseEdited(c.new, edited!) : undefined } catch (error) {
      applyError.value = `${c.field} ${(error as Error).message}.`
      return
    }
    resolvedDecisions.push({ ...d, finalValue })
  }

  try {
    await api.put(`/api/ai/proposals/${proposal.value.id}`, {
      decisions: resolvedDecisions,
      acceptImage: attachImage.value ? imageDecision.value === 'accepted' : undefined,
    })
  } catch (error) {
    // e.g. the vault rejects an edited stat block: keep the review open so it can be fixed
    applyError.value = error instanceof Error ? error.message : 'Could not apply the proposal.'
    return
  }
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
      <span class="ui-label ui-label-accent overlay-what">
        Quill proposal<template v-if="!currentData"> · new {{ proposal.entityType }}</template><template v-if="proposal.status !== 'pending'"> · {{ proposal.status }}</template>
      </span>
      <div class="overlay-actions">
        <button class="ui-text-btn danger" @click="rejectAll">Reject all</button>
        <button class="ui-btn-outline" @click="apply">
          <Check :size="13" /> Apply {{ acceptedCount }} of {{ totalItems }} changes
        </button>
      </div>
      <div class="topbar-divider" />
    </div>
    <p v-if="applyError" class="ui-error apply-error" role="alert">{{ applyError }}</p>

    <!-- SCROLLABLE CONTENT -->
    <div class="overlay-scroll">
      <div class="overlay-column">
        <EntityBanner :entity-type="proposal.entityType" :slug="proposal.slug" :data="bannerData" readonly />

        <!-- REASONING -->
        <div v-if="proposal.reasoning" class="overlay-reasoning">
          <div class="ui-label ui-label-accent section-label">Quill's reasoning</div>
          <div class="reasoning-text">{{ proposal.reasoning }}</div>
        </div>
        <div class="section-divider" />

        <!-- FRONTMATTER CHANGES -->
        <div class="ui-label ui-label-accent section-label">Field changes</div>

        <div v-for="c in fieldChanges" :key="c.field" class="field-row">
          <div class="field-row-header">
            <span class="field-name">{{ c.field }}</span>
            <div class="field-actions">
              <button
                class="ui-pill field-btn accept"
                :class="{ active: decisions.get(c.field)?.decision === 'accepted' }"
                :aria-pressed="decisions.get(c.field)?.decision === 'accepted'"
                @click="toggleDecision(c.field, 'accepted')"
              ><Check :size="11" /> Accept</button>
              <button
                class="ui-pill field-btn reject"
                :class="{ active: decisions.get(c.field)?.decision === 'rejected' }"
                :aria-pressed="decisions.get(c.field)?.decision === 'rejected'"
                @click="toggleDecision(c.field, 'rejected')"
              ><X :size="11" /> Reject</button>
            </div>
          </div>
          <div v-if="c.old === null || c.old === undefined || c.old === ''" class="field-old empty">(empty)</div>
          <div v-else-if="featureLines(c.field, c.old)" class="field-old">{{ featureLines(c.field, c.old)!.map(f => f.name).join(', ') }}</div>
          <div v-else class="field-old">{{ display(c.old) }}</div>
          <div v-if="previewFeatures(c)" class="feature-preview">
            <div v-for="f in previewFeatures(c)" :key="f.name" class="feature-preview-item">
              <strong>{{ f.name }}</strong>
              <FeatureLines :lines="f.lines" />
            </div>
          </div>
          <textarea
            :value="editedValues.get(c.field)"
            class="field-new"
            :class="{ rejected: decisions.get(c.field)?.decision === 'rejected', json: structured(c.new) }"
            :rows="structured(c.new) ? 10 : 2"
            :aria-label="`${c.field} (proposed)`"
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
                class="ui-pill field-btn accept"
                :class="{ active: imageDecision === 'accepted' }"
                :aria-pressed="imageDecision === 'accepted'"
                @click="imageDecision = 'accepted'"
              ><Check :size="11" /> Accept</button>
              <button
                class="ui-pill field-btn reject"
                :class="{ active: imageDecision === 'rejected' }"
                :aria-pressed="imageDecision === 'rejected'"
                @click="imageDecision = 'rejected'"
              ><X :size="11" /> Reject</button>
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
          <span class="ui-label ui-label-accent">Body text</span>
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
                class="ui-pill field-btn accept"
                :class="{ active: decisions.get('body')?.decision === 'accepted' }"
                :aria-pressed="decisions.get('body')?.decision === 'accepted'"
                @click="toggleDecision('body', 'accepted')"
              ><Check :size="11" /> Accept</button>
              <button
                class="ui-pill field-btn reject"
                :class="{ active: decisions.get('body')?.decision === 'rejected' }"
                :aria-pressed="decisions.get('body')?.decision === 'rejected'"
                @click="toggleDecision('body', 'rejected')"
              ><X :size="11" /> Reject</button>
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
.apply-error { margin: 0; padding: 8px 24px; }
.feature-preview { display: flex; flex-direction: column; gap: 10px; margin: 6px 0 8px; font-size: 13px; }
.feature-preview-item strong { display: block; font-family: var(--font-display); font-weight: 400; font-size: 15px; color: var(--text-primary); margin-bottom: 2px; }
.field-new.json { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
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
.overlay-actions { display: flex; gap: 12px; align-items: center; }
.topbar-divider {
  position: absolute; bottom: 0; left: 10%; right: 10%;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--accent-line-strong), transparent);
}

/* Scrollable content */
.overlay-scroll {
  flex: 1; overflow-y: auto; display: flex; justify-content: center;
}
.overlay-column {
  --pad-x: 64px; --pad-y: 24px; /* EntityBanner bleeds to these edges */
  width: 100%; padding: var(--pad-y) var(--pad-x);
}
.overlay-what { flex: 1; text-align: center; }

/* Section labels and dividers */
.section-label { display: block; margin-bottom: 14px; } /* text style from .ui-label */
.section-divider {
  height: 1px; margin: 24px 0;
  background: linear-gradient(90deg, transparent, var(--accent-line), transparent);
}

/* Reasoning */
.overlay-reasoning { margin-bottom: 0; }
.reasoning-text {
  padding-left: 14px; border-left: 1px solid var(--accent-line);
  font-family: var(--font-display); font-size: 16px; font-style: italic; line-height: 1.7; color: var(--text-secondary);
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
  font-size: 16px; color: var(--text-primary);
}
.field-actions { display: flex; gap: 6px; }
/* pill shape from .ui-pill (assets/css/ui.css); only the decision colours live here */
.field-btn { font-size: 11px; padding: 2px 10px; }
.field-btn.accept.active, .field-btn.accept:hover { color: var(--green); border-color: color-mix(in srgb, var(--green) 55%, transparent); }
.field-btn.reject.active, .field-btn.reject:hover { color: var(--red); border-color: color-mix(in srgb, var(--red) 55%, transparent); }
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
