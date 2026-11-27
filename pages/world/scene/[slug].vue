<script setup lang="ts">
import { tokenInitials } from '~/utils/tokenInitials'
import { ArrowLeft, ExternalLink, Trash2, Plus, GripVertical, Edit2 } from '@lucide/vue'
import type { SceneBeat } from '~/server/utils/db'

const route = useRoute()
const router = useRouter()
const api = useApi()
const slug = route.params.slug as string

const { data: entity } = await useAsyncData(`scene-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; slug: string; obsidianUri?: string }>(`/api/vault/scene/${slug}`)
)

const { groupedEntities, entityLinkColor, openEntity, resolvedEntities } = useWikilinks(entity)
const { tokenFor } = useEntityTokens()
const linkedToken = (name: string) => tokenFor(resolvedEntities.value[name]?.entityType, resolvedEntities.value[name]?.slug)

function updateEncounter(data: Record<string, unknown>) {
  if (entity.value) entity.value = { ...entity.value, data }
}

const {
  beats, beatOutcomes, sceneOutcomes,
  createBeat, updateBeat, deleteBeat,
  createBeatOutcome, deleteBeatOutcome,
  createSceneOutcome, deleteSceneOutcome,
  refresh: refreshBeats,
} = useBeats(slug)

onMounted(() => refreshBeats())

const bodySections = computed(() => {
  const body = entity.value?.body ?? ''
  const lines = body.split('\n')
  const sections: Array<{ header: string | null; headerLine: string; bodyContent: string }> = []
  let currentHeader: string | null = null
  let currentHeaderLine = ''
  let currentLines: string[] = []
  for (const line of lines) {
    const headerMatch = line.match(/^#{1,4}\s+(.+)/)
    if (headerMatch) {
      sections.push({ header: currentHeader, headerLine: currentHeaderLine, bodyContent: currentLines.join('\n') })
      currentHeader = headerMatch[1].trim()
      currentHeaderLine = line
      currentLines = []
    } else {
      currentLines.push(line)
    }
  }
  sections.push({ header: currentHeader, headerLine: currentHeaderLine, bodyContent: currentLines.join('\n') })
  return sections
})

function beatsForAnchor(anchor: string | null): SceneBeat[] {
  return beats.value.filter(b => b.anchorHeader === anchor)
}

const outcomeInputs = reactive<Record<number, string>>({})
const editingBeat = ref<SceneBeat | null>(null)

const addingBeatAt = ref<string | null>(null)
const newBeatDesc = ref('')

function insertKey(anchor: string | null, position: 'top' | 'bottom'): string {
  return `${anchor ?? '__top__'}::${position}`
}

function showAddBeat(key: string) {
  if (addingBeatAt.value === key) {
    addingBeatAt.value = null
    newBeatDesc.value = ''
    return
  }
  addingBeatAt.value = key
  newBeatDesc.value = ''
  nextTick(() => {
    document.querySelector<HTMLInputElement>('.beat-add-input')?.focus()
  })
}

function anchorFromKey(key: string): string | null {
  const anchor = key.split('::')[0]
  return anchor === '__top__' ? null : anchor
}

async function submitNewBeat() {
  if (!newBeatDesc.value.trim() || addingBeatAt.value === null) return
  const anchor = anchorFromKey(addingBeatAt.value)
  const isTop = addingBeatAt.value.endsWith('::top')
  const existing = beats.value.filter(b => b.anchorHeader === anchor)
  const sortOrder = isTop ? 0 : existing.length
  if (isTop && existing.length > 0) {
    for (let i = 0; i < existing.length; i++) {
      await updateBeat(existing[i].id, { sortOrder: i + 1 })
    }
  }
  await createBeat({
    description: newBeatDesc.value.trim(),
    anchorHeader: anchor,
    sortOrder,
  })
  newBeatDesc.value = ''
  addingBeatAt.value = null
}

function cancelAddBeat() {
  addingBeatAt.value = null
  newBeatDesc.value = ''
}

const addingOutcome = ref(false)
const newSceneOutcomeTitle = ref('')
const newSceneOutcomeDesc = ref('')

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

const headers = computed(() => {
  return bodySections.value
    .filter(s => s.header !== null)
    .map(s => s.header!)
})

async function addOutcome(beatId: number) {
  const text = (outcomeInputs[beatId] ?? '').trim()
  if (!text) return
  const outcomes = beatOutcomes.value[beatId] ?? []
  await createBeatOutcome(beatId, { description: text, sortOrder: outcomes.length })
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


const hiddenFields = new Set(['name', 'slug', 'type', 'status', 'tags', 'sceneType', 'adversaries', 'environments'])
// frontmatter keys as readable labels: sceneType / scene_type -> "scene type"
const fieldLabel = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase()

const { data: sceneImageData } = await useAsyncData(`scene-image-${slug}`, () =>
  api.get<{ filename: string | null }>(`/api/table/images?ownerType=scene&ownerRef=${encodeURIComponent(slug)}`).catch(() => ({ filename: null })),
)
const sceneImage = computed(() => sceneImageData.value?.filename ? `/api/table/images/${sceneImageData.value.filename}` : null)

function hasWikilink(value: unknown): boolean {
  const str = String(Array.isArray(value) ? value.join(', ') : value ?? '')
  return /\[\[/.test(str)
}

function getMetadataFields(): Array<{ key: string; value: string }> {
  if (!entity.value) return []
  return Object.entries(entity.value.data)
    .filter(([key]) => !hiddenFields.has(key))
    .filter(([, value]) => value != null && value !== '')
    .filter(([, value]) => !hasWikilink(value))
    .map(([key, value]) => ({
      key,
      value: String(Array.isArray(value) ? value.join(', ') : value),
    }))
}

async function confirmDelete() {
  const name = String(entity.value?.data?.name ?? slug)
  if (!confirm(`Delete "${name}"? This will remove the file from your vault.`)) return
  await api.del(`/api/vault/scene/${slug}`)
  router.push('/world/scene')
}
</script>

<template>
  <div class="entity-detail">
    <Teleport to="#page-title">
      <NuxtLink to="/world/scene" class="back-link"><ArrowLeft :size="14" /></NuxtLink>
    </Teleport>

    <div v-if="entity" class="entity-content">
      <!-- same banner as the other entity pages, fed with the scene's table image -->
      <EntityBanner entity-type="scene" :slug="slug" :data="entity.data" :image="sceneImage">
        <a v-if="entity.obsidianUri" :href="entity.obsidianUri" class="btn-action"><ExternalLink :size="13" /> Obsidian</a>
        <button class="btn-action btn-delete" @click="confirmDelete"><Trash2 :size="13" /> Delete</button>
      </EntityBanner>
      <SceneEncounterPanel :scene-slug="slug" :scene-data="entity.data" editable @updated="updateEncounter" />

      <!-- Linked entities -->
      <h2 v-if="groupedEntities.length" class="ui-section-heading">In this scene</h2>
      <div v-if="groupedEntities.length" class="linked-entities">
        <template v-for="group in groupedEntities" :key="group.type">
          <button
            v-for="name in group.entities"
            :key="name"
            type="button"
            class="linked-entity ui-art-row compact"
            @click="openEntity(name)"
          >
            <ArtStrip :image="linkedToken(name)" :entity-type="resolvedEntities[name]?.entityType" :initials="tokenInitials(name)" />
            <div class="ui-art-text">
              <span class="ui-label linked-type"><component :is="group.icon" :size="11" /> {{ resolvedEntities[name]?.entityType ?? group.type }}</span>
              <span class="ui-art-name linked-name" :style="{ color: entityLinkColor(name) }">{{ name }}</span>
            </div>
          </button>
        </template>
      </div>

      <!-- Metadata bar -->
      <dl v-if="getMetadataFields().length" class="ui-facts metadata-bar">
        <div v-for="field in getMetadataFields()" :key="field.key">
          <dt>{{ fieldLabel(field.key) }}</dt>
          <dd>{{ field.value }}</dd>
        </div>
      </dl>

      <h2 class="ui-section-heading">Table images <span class="ui-section-meta">Shown on the player screen when this scene runs</span></h2>
      <div class="table-images">
        <SceneGallery :slug="slug" mode="edit" />
        <TableImageDrop owner-type="scene_combat" :owner-ref="slug" label="Combat image" />
      </div>

      <!-- Transition divider -->
      <div class="body-divider" />

      <!-- Body content with inline beats -->
      <div v-if="entity.body" class="body-content">
        <template v-for="(section, i) in bodySections" :key="i">
          <!-- First section (no header): intro content + top beats -->
          <template v-if="!section.header">
            <WikilinkBody v-if="section.bodyContent.trim()" :text="section.bodyContent" />

            <div class="beat-insert-point" @click="showAddBeat(insertKey(null, 'top'))">
              <span class="insert-icon"><Plus :size="11" /></span>
            </div>
            <Transition name="fade">
              <div v-if="addingBeatAt === insertKey(null, 'top')" class="beat-add-form">
                <input v-model="newBeatDesc" class="ui-underline-input beat-add-input" placeholder="Beat description…" @keydown.enter="submitNewBeat" @keydown.escape="cancelAddBeat" />
                <button class="ui-text-btn beat-add-submit" aria-label="Add beat" @click="submitNewBeat"><Plus :size="12" /> Add</button>
              </div>
            </Transition>

            <div v-if="beatsForAnchor(null).length" class="inline-beats-group">
              <div v-for="beat in beatsForAnchor(null)" :key="beat.id" class="edit-beat-item">
                <div class="edit-beat-row ui-divider">
                  <GripVertical :size="12" class="drag-handle" />
                  <span class="edit-beat-text">{{ beat.description }}</span>
                  <button class="icon-btn" aria-label="Edit beat" @click="startEdit(beat)"><Edit2 :size="12" /></button>
                  <button class="icon-btn danger" aria-label="Delete beat" @click="removeBeat(beat.id)"><Trash2 :size="12" /></button>
                </div>
                <div v-if="(beatOutcomes[beat.id] ?? []).length" class="edit-beat-outcomes">
                  <span v-for="o in beatOutcomes[beat.id]" :key="o.id" class="ui-chip outcome-tag">
                    {{ o.description }}
                    <button class="outcome-remove" @click="deleteBeatOutcome(beat.id, o.id)">&times;</button>
                  </span>
                </div>
                <div class="edit-beat-outcome-add">
                  <input :value="outcomeInputs[beat.id] ?? ''" class="ui-underline-input outcome-input" placeholder="Add outcome…" @input="e => outcomeInputs[beat.id] = (e.target as HTMLInputElement).value" @keydown.enter="addOutcome(beat.id)" />
                </div>
              </div>
            </div>

            <div class="beat-insert-point" @click="showAddBeat(insertKey(null, 'bottom'))">
              <span class="insert-icon"><Plus :size="11" /></span>
            </div>
            <Transition name="fade">
              <div v-if="addingBeatAt === insertKey(null, 'bottom')" class="beat-add-form">
                <input v-model="newBeatDesc" class="ui-underline-input beat-add-input" placeholder="Beat description…" @keydown.enter="submitNewBeat" @keydown.escape="cancelAddBeat" />
                <button class="ui-text-btn beat-add-submit" aria-label="Add beat" @click="submitNewBeat"><Plus :size="12" /> Add</button>
              </div>
            </Transition>
          </template>

          <!-- Sections with headers -->
          <template v-else>
            <!-- Render header line -->
            <WikilinkBody v-if="section.headerLine" :text="section.headerLine" />

            <!-- Insert point right under header -->
            <div class="beat-insert-point" @click="showAddBeat(insertKey(section.header, 'top'))">
              <span class="insert-icon"><Plus :size="11" /></span>
            </div>
            <Transition name="fade">
              <div v-if="addingBeatAt === insertKey(section.header, 'top')" class="beat-add-form">
                <input v-model="newBeatDesc" class="ui-underline-input beat-add-input" placeholder="Beat description…" @keydown.enter="submitNewBeat" @keydown.escape="cancelAddBeat" />
                <button class="ui-text-btn beat-add-submit" aria-label="Add beat" @click="submitNewBeat"><Plus :size="12" /> Add</button>
              </div>
            </Transition>

            <!-- Existing beats -->
            <div v-if="beatsForAnchor(section.header).length" class="inline-beats-group">
              <div v-for="beat in beatsForAnchor(section.header)" :key="beat.id" class="edit-beat-item">
                <div class="edit-beat-row ui-divider">
                  <GripVertical :size="12" class="drag-handle" />
                  <span class="edit-beat-text">{{ beat.description }}</span>
                  <button class="icon-btn" aria-label="Edit beat" @click="startEdit(beat)"><Edit2 :size="12" /></button>
                  <button class="icon-btn danger" aria-label="Delete beat" @click="removeBeat(beat.id)"><Trash2 :size="12" /></button>
                </div>
                <div v-if="(beatOutcomes[beat.id] ?? []).length" class="edit-beat-outcomes">
                  <span v-for="o in beatOutcomes[beat.id]" :key="o.id" class="ui-chip outcome-tag">
                    {{ o.description }}
                    <button class="outcome-remove" @click="deleteBeatOutcome(beat.id, o.id)">&times;</button>
                  </span>
                </div>
                <div class="edit-beat-outcome-add">
                  <input :value="outcomeInputs[beat.id] ?? ''" class="ui-underline-input outcome-input" placeholder="Add outcome…" @input="e => outcomeInputs[beat.id] = (e.target as HTMLInputElement).value" @keydown.enter="addOutcome(beat.id)" />
                </div>
              </div>
            </div>

            <!-- Section body content -->
            <WikilinkBody v-if="section.bodyContent.trim()" :text="section.bodyContent" />

            <!-- Insert point after content -->
            <div class="beat-insert-point" @click="showAddBeat(insertKey(section.header, 'bottom'))">
              <span class="insert-icon"><Plus :size="11" /></span>
            </div>
            <Transition name="fade">
              <div v-if="addingBeatAt === insertKey(section.header, 'bottom')" class="beat-add-form">
                <input v-model="newBeatDesc" class="ui-underline-input beat-add-input" placeholder="Beat description…" @keydown.enter="submitNewBeat" @keydown.escape="cancelAddBeat" />
                <button class="ui-text-btn beat-add-submit" aria-label="Add beat" @click="submitNewBeat"><Plus :size="12" /> Add</button>
              </div>
            </Transition>
          </template>
        </template>
      </div>

      <!-- Scene Outcomes -->
      <section class="outcomes-section">
        <h2 class="ui-section-heading outcomes-title">Scene outcomes</h2>
        <p class="ui-help outcomes-hint">Predefined outcomes for when this scene is deactivated during a session.</p>

        <ul v-if="sceneOutcomes.length" class="ui-list">
          <li v-for="outcome in sceneOutcomes" :key="outcome.id" class="ui-row outcome-item">
            <span class="outcome-item-title">{{ outcome.title }}</span>
            <span v-if="outcome.description" class="ui-row-meta outcome-item-desc">{{ outcome.description }}</span>
            <span class="ui-row-actions">
              <button class="icon-btn danger" aria-label="Delete outcome" @click="removeSceneOutcome(outcome.id)"><Trash2 :size="12" /></button>
            </span>
          </li>
        </ul>

        <div v-if="addingOutcome" class="outcome-add-form">
          <input v-model="newSceneOutcomeTitle" class="ui-underline-input outcome-form-input" placeholder="Outcome title…" />
          <input v-model="newSceneOutcomeDesc" class="ui-underline-input outcome-form-input" placeholder="Description (optional)…" />
          <div class="outcome-add-actions">
            <button class="ui-btn-outline save-btn" @click="addSceneOutcomeEntry">Add</button>
            <button class="ui-text-btn cancel-edit-btn" @click="addingOutcome = false">Cancel</button>
          </div>
        </div>
        <button v-else class="ui-text-btn add-outcome-btn" @click="addingOutcome = true">
          <Plus :size="12" /> Add Outcome
        </button>
      </section>

      <!-- Edit beat overlay -->
      <Teleport to="body">
        <Transition name="fade">
          <div v-if="editingBeat" class="ui-dialog-backdrop edit-overlay" @click.self="editingBeat = null">
            <div class="ui-dialog narrow edit-panel" role="dialog" aria-modal="true" aria-label="Edit beat">
              <header class="ui-dialog-head"><h3 class="ui-dialog-title">Edit beat</h3></header>
              <label class="ui-label edit-label" for="edit-beat-desc">Description</label>
              <textarea id="edit-beat-desc" v-model="editingBeat.description" class="ui-writing edit-textarea" rows="3" />
              <label class="ui-label edit-label" for="edit-beat-anchor">Anchor</label>
              <select id="edit-beat-anchor" v-model="editingBeat.anchorHeader" class="ui-underline-input edit-select">
                <option :value="null">Top of scene</option>
                <option v-for="h in headers" :key="h" :value="h">After: {{ h }}</option>
              </select>
              <div class="ui-dialog-foot edit-actions">
                <button class="ui-text-btn cancel-edit-btn" @click="editingBeat = null">Cancel</button>
                <button class="ui-btn-outline save-btn" @click="saveEdit">Save</button>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>

      <!-- Attachments -->
      <div v-if="entity.data.image" class="attachments">
        <h2 class="ui-section-heading">Attachments</h2>
        <a :href="`/api/vault/scene/${slug}/image/${entity.data.image}`" target="_blank" class="attachment-item">
          <img :src="`/api/vault/scene/${slug}/image/${entity.data.image}`" :alt="String(entity.data.image)" />
          <span class="attachment-name">{{ entity.data.image }}</span>
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.entity-detail { --pad-x: 32px; --pad-y: 28px; padding: var(--pad-y) var(--pad-x); }

/* Topbar */
.back-link {
  position: absolute; left: 20px; top: 50%; transform: translateY(-50%);
  display: inline-flex; align-items: center;
  color: var(--accent); text-decoration: none;
  transition: opacity var(--transition-fast);
}
.back-link:hover { opacity: 0.7; text-decoration: none; }

/* Page actions */
.btn-action {
  font-size: 11px; color: var(--text-muted); text-decoration: none;
  padding: 4px 0; background: none; border: none;
  display: inline-flex; align-items: center; gap: 4px; cursor: pointer;
  transition: color var(--transition-fast);
}
.btn-action:hover { color: var(--accent); text-decoration: none; }
.btn-delete:hover { color: var(--red); }

/* tiles use the compact art row from assets/css/ui.css */
.linked-entities { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0 24px; margin-bottom: 8px; }
.linked-entity { width: 100%; padding: 0 8px; text-align: left; cursor: pointer; border: none; border-radius: 0; background: none; }
.linked-type { display: inline-flex; align-items: center; gap: 4px; }
.linked-name { font-size: 16px; }
/* Metadata bar */
.metadata-bar { flex-direction: row; flex-wrap: wrap; gap: 14px 40px; margin: 18px 0 8px; }

/* Body transition */
.body-divider {
  height: 1px; margin-bottom: 24px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.3), transparent 70%);
}

/* Body content */
.body-content {
  font-size: 14px; line-height: 1.8;
  color: var(--text-secondary);
}
.body-content :deep(.wikilink-body) {
  font-size: 14px; line-height: 1.8;
}
.body-content :deep(.wikilink-body p) {
  margin: 0 0 12px;
}
.body-content :deep(.wikilink-body h2) {
  font-family: var(--font-display);
  font-size: 18px; font-weight: 400;
  color: var(--accent);
  margin: 32px 0 12px;
  padding-bottom: 8px;
  position: relative;
}
.body-content :deep(.wikilink-body h2)::after {
  content: '';
  position: absolute; bottom: 0; left: 0; right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 50%);
}
.body-content :deep(.wikilink-body h3) {
  font-family: var(--font-display);
  font-size: 15px; font-weight: 400;
  color: var(--accent); opacity: 0.8;
  margin: 24px 0 8px;
}
.body-content :deep(.wikilink-body h4) {
  font-size: 13px; font-weight: 600;
  color: var(--text-primary);
  margin: 16px 0 4px;
}
.body-content :deep(.wikilink-body blockquote) {
  border-left: 2px solid rgba(208, 152, 92, 0.3);
  margin: 12px 0; padding: 4px 16px;
  color: var(--text-secondary); font-style: italic;
}
.body-content :deep(.wikilink-body strong) { color: var(--text-primary); }
.body-content :deep(.wikilink-body ul),
.body-content :deep(.wikilink-body ol) {
  margin: 4px 0 12px; padding-left: 22px;
}
.body-content :deep(.wikilink-body li) { margin-bottom: 4px; }

/* Hover insert points */
.beat-insert-point {
  position: relative;
  height: 22px;
  display: flex;
  align-items: center;
  cursor: pointer;
}
.beat-insert-point::before,
.beat-insert-point::after {
  content: '';
  position: absolute;
  top: 50%;
  height: 1px;
  opacity: 0;
  transition: opacity var(--transition-base);
  pointer-events: none;
}
.beat-insert-point::before {
  left: 0;
  right: calc(50% + 14px);
  background: linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.45));
}
.beat-insert-point::after {
  left: calc(50% + 14px);
  right: 0;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.45), transparent);
}
.beat-insert-point:hover::before,
.beat-insert-point:hover::after { opacity: 1; }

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
  opacity: 0;
  transition: opacity var(--transition-base);
}
.beat-insert-point:hover .insert-icon { opacity: 0.5; }
.beat-insert-point:hover:active .insert-icon { opacity: 1; }

/* Add beat form (expanded from insert point) */
.beat-add-form { display: flex; align-items: center; gap: 12px; margin: 4px 0 8px; padding-left: 12px; border-left: 1px solid var(--accent-line); }
.beat-add-input { flex: 1; font-size: 13px; }
.beat-add-submit { color: var(--accent); }

/* Inline beats: open rows on a copper rule */
.inline-beats-group { margin: 6px 0; padding-left: 12px; border-left: 1px solid var(--accent-line); }
.edit-beat-item { padding-bottom: 6px; }
.edit-beat-row { display: flex; align-items: center; gap: 8px; padding: 8px 4px; transition: background var(--transition-fast); }
.edit-beat-row:hover { background: var(--accent-bg); }
.drag-handle { color: var(--text-muted); cursor: grab; flex-shrink: 0; }
.edit-beat-text { flex: 1; font-size: 14px; color: var(--text-primary); }

.icon-btn { display: inline-flex; padding: 0; background: none; border: none; color: var(--text-muted); cursor: pointer; flex-shrink: 0; }
.icon-btn:hover { color: var(--accent); }
.icon-btn.danger:hover { color: var(--red); }

.edit-beat-outcomes { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; padding-left: 24px; }
.outcome-tag { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; }
.outcome-remove { padding: 0; background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 13px; line-height: 1; }
.outcome-remove:hover { color: var(--red); }
.edit-beat-outcome-add { margin-top: 2px; padding-left: 24px; }
.outcome-input { font-size: 12px; border-bottom-color: transparent; }
.outcome-input:hover { border-bottom-color: var(--border); }
.outcome-input:focus { border-bottom-color: var(--accent); }

/* Scene outcomes */
.outcomes-section { margin-top: 24px; }
.outcomes-hint { margin-bottom: 6px; }
.outcome-item { align-items: baseline; }
.outcome-item-title { font-size: 14px; color: var(--text-primary); }
.outcome-add-form { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
.outcome-add-actions { display: flex; align-items: center; gap: 16px; margin-top: 4px; }
.add-outcome-btn { margin-top: 12px; }
.add-outcome-btn:hover { color: var(--accent); }

/* Edit overlay */
.edit-panel { display: flex; flex-direction: column; gap: 10px; }
.edit-label { margin-top: 4px; }
.edit-textarea { min-height: 90px; font-size: 15px; }
.edit-select { cursor: pointer; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* Attachments */
.attachments { margin-top: 32px; }
.attachment-item {
  display: inline-block; text-decoration: none; color: var(--text-secondary);
}
.attachment-item img {
  max-width: 100%; max-height: 300px; border-radius: 6px;
  border: 1px solid var(--border); display: block;
  transition: border-color var(--transition-fast);
}
.attachment-item img:hover { border-color: var(--accent); }
.attachment-name {
  font-size: 12px; color: var(--text-muted); margin-top: 6px; display: block;
}
.table-images { display: flex; flex-direction: column; gap: 8px; margin: 12px 0; }
</style>
