<script setup lang="ts">
import { ArrowLeft, ExternalLink, Trash2, Users, MapPin, Shield, Sword, ScrollText, Clapperboard, Plus, GripVertical, Edit2 } from '@lucide/vue'
import type { FunctionalComponent } from 'vue'
import type { SceneBeat } from '~/server/utils/db'

const ENTITY_TYPE_ICONS: Record<string, FunctionalComponent> = {
  npc: Users,
  location: MapPin,
  faction: Shield,
  item: Sword,
  lore: ScrollText,
  scene: Clapperboard,
}

const route = useRoute()
const router = useRouter()
const api = useApi()
const slideOver = useSlideOver()
const slug = route.params.slug as string
const entityColor = useEntityColor('scene')

const { data: entity } = await useAsyncData(`scene-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; slug: string; obsidianUri?: string }>(`/api/vault/scene/${slug}`)
)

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

const resolvedEntities = ref<Record<string, { entityType: string; slug: string }>>({})

function extractWikilinks(): string[] {
  if (!entity.value) return []
  const names = new Set<string>()
  const sources = [entity.value.body ?? '', ...Object.values(entity.value.data).map(v => String(v ?? ''))]
  for (const str of sources) {
    for (const m of str.matchAll(/\[\[([^\]|]+?)(?:\|[^\]]+)?\]\]/g)) {
      names.add(m[1])
    }
  }
  return [...names]
}

watch(entity, () => {
  for (const name of extractWikilinks()) {
    if (resolvedEntities.value[name]) continue
    api.get<{ entityType: string; slug: string }>(`/api/vault/resolve/${encodeURIComponent(name)}`)
      .then(r => { resolvedEntities.value[name] = r })
      .catch(() => {})
  }
}, { immediate: true })

function entityLinkColor(name: string): string {
  const type = resolvedEntities.value[name]?.entityType
  if (!type) return 'var(--text-secondary)'
  return useEntityColor(type).value.color
}

function openEntity(name: string) {
  const resolved = resolvedEntities.value[name]
  if (resolved?.entityType) {
    slideOver.open(resolved.entityType, resolved.slug)
  }
}

const groupedEntities = computed(() => {
  const wikilinks = extractWikilinks()
  if (!wikilinks.length) return []
  const groups: Record<string, string[]> = {}
  for (const name of wikilinks) {
    const type = resolvedEntities.value[name]?.entityType ?? 'unknown'
    if (!groups[type]) groups[type] = []
    groups[type].push(name)
  }
  const order = ['npc', 'location', 'faction', 'item', 'lore', 'scene']
  return order
    .filter(t => groups[t])
    .map(t => ({ type: t, icon: ENTITY_TYPE_ICONS[t], entities: groups[t] }))
})

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function getSubtitle(): string {
  if (!entity.value?.data.sceneType) return ''
  return capitalize(String(entity.value.data.sceneType))
}

const hiddenFields = new Set(['name', 'slug', 'status', 'tags', 'sceneType'])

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
      <div class="page-actions">
        <a v-if="entity.obsidianUri" :href="entity.obsidianUri" class="btn-action"><ExternalLink :size="13" /> Obsidian</a>
        <button class="btn-action btn-delete" @click="confirmDelete"><Trash2 :size="13" /> Delete</button>
      </div>

      <!-- Hero header -->
      <div class="hero">
        <div class="hero-type" :style="{ color: entityColor.color }">Scene</div>
        <h1 class="hero-name">{{ entity.data.name }}</h1>
        <div v-if="getSubtitle()" class="hero-subtitle">{{ getSubtitle() }}</div>
        <div v-if="entity.data.status" class="hero-status" :class="`status-${entity.data.status}`">&#9679; {{ entity.data.status }}</div>
        <div v-if="entity.data.tags && (entity.data.tags as string[]).length" class="hero-tags">{{ (entity.data.tags as string[]).join(' · ') }}</div>
        <div class="hero-divider" />
      </div>

      <!-- Linked entities -->
      <div v-if="groupedEntities.length" class="linked-entities">
        <div v-for="group in groupedEntities" :key="group.type" class="entity-group">
          <component :is="group.icon" :size="12" class="entity-group-icon" />
          <span v-for="(name, i) in group.entities" :key="name">
            <span v-if="i > 0" class="entity-sep">, </span>
            <span class="linked-entity" :style="{ color: entityLinkColor(name) }" @click="openEntity(name)">{{ name }}</span>
          </span>
        </div>
      </div>

      <!-- Metadata bar -->
      <div v-if="getMetadataFields().length" class="metadata-bar">
        <div v-for="field in getMetadataFields()" :key="field.key" class="meta-item">
          <span class="meta-label">{{ field.key }}</span>
          <span class="meta-value">{{ field.value }}</span>
        </div>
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
                <input v-model="newBeatDesc" class="beat-add-input" placeholder="Beat description..." @keydown.enter="submitNewBeat" @keydown.escape="cancelAddBeat" />
                <button class="beat-add-submit" @click="submitNewBeat"><Plus :size="12" /></button>
              </div>
            </Transition>

            <div v-if="beatsForAnchor(null).length" class="inline-beats-group">
              <div v-for="beat in beatsForAnchor(null)" :key="beat.id" class="edit-beat-item">
                <div class="edit-beat-row">
                  <GripVertical :size="12" class="drag-handle" />
                  <span class="edit-beat-text">{{ beat.description }}</span>
                  <button class="icon-btn" @click="startEdit(beat)"><Edit2 :size="12" /></button>
                  <button class="icon-btn danger" @click="removeBeat(beat.id)"><Trash2 :size="12" /></button>
                </div>
                <div v-if="(beatOutcomes[beat.id] ?? []).length" class="edit-beat-outcomes">
                  <span v-for="o in beatOutcomes[beat.id]" :key="o.id" class="outcome-tag">
                    {{ o.description }}
                    <button class="outcome-remove" @click="deleteBeatOutcome(beat.id, o.id)">&times;</button>
                  </span>
                </div>
                <div class="edit-beat-outcome-add">
                  <input :value="outcomeInputs[beat.id] ?? ''" class="outcome-input" placeholder="Add outcome..." @input="e => outcomeInputs[beat.id] = (e.target as HTMLInputElement).value" @keydown.enter="addOutcome(beat.id)" />
                </div>
              </div>
            </div>

            <div class="beat-insert-point" @click="showAddBeat(insertKey(null, 'bottom'))">
              <span class="insert-icon"><Plus :size="11" /></span>
            </div>
            <Transition name="fade">
              <div v-if="addingBeatAt === insertKey(null, 'bottom')" class="beat-add-form">
                <input v-model="newBeatDesc" class="beat-add-input" placeholder="Beat description..." @keydown.enter="submitNewBeat" @keydown.escape="cancelAddBeat" />
                <button class="beat-add-submit" @click="submitNewBeat"><Plus :size="12" /></button>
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
                <input v-model="newBeatDesc" class="beat-add-input" placeholder="Beat description..." @keydown.enter="submitNewBeat" @keydown.escape="cancelAddBeat" />
                <button class="beat-add-submit" @click="submitNewBeat"><Plus :size="12" /></button>
              </div>
            </Transition>

            <!-- Existing beats -->
            <div v-if="beatsForAnchor(section.header).length" class="inline-beats-group">
              <div v-for="beat in beatsForAnchor(section.header)" :key="beat.id" class="edit-beat-item">
                <div class="edit-beat-row">
                  <GripVertical :size="12" class="drag-handle" />
                  <span class="edit-beat-text">{{ beat.description }}</span>
                  <button class="icon-btn" @click="startEdit(beat)"><Edit2 :size="12" /></button>
                  <button class="icon-btn danger" @click="removeBeat(beat.id)"><Trash2 :size="12" /></button>
                </div>
                <div v-if="(beatOutcomes[beat.id] ?? []).length" class="edit-beat-outcomes">
                  <span v-for="o in beatOutcomes[beat.id]" :key="o.id" class="outcome-tag">
                    {{ o.description }}
                    <button class="outcome-remove" @click="deleteBeatOutcome(beat.id, o.id)">&times;</button>
                  </span>
                </div>
                <div class="edit-beat-outcome-add">
                  <input :value="outcomeInputs[beat.id] ?? ''" class="outcome-input" placeholder="Add outcome..." @input="e => outcomeInputs[beat.id] = (e.target as HTMLInputElement).value" @keydown.enter="addOutcome(beat.id)" />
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
                <input v-model="newBeatDesc" class="beat-add-input" placeholder="Beat description..." @keydown.enter="submitNewBeat" @keydown.escape="cancelAddBeat" />
                <button class="beat-add-submit" @click="submitNewBeat"><Plus :size="12" /></button>
              </div>
            </Transition>
          </template>
        </template>
      </div>

      <!-- Scene Outcomes -->
      <section class="outcomes-section">
        <h3 class="outcomes-title">Scene Outcomes</h3>
        <p class="outcomes-hint">Predefined outcomes for when this scene is deactivated during a session.</p>

        <div v-for="outcome in sceneOutcomes" :key="outcome.id" class="outcome-item">
          <span class="outcome-item-title">{{ outcome.title }}</span>
          <span v-if="outcome.description" class="outcome-item-desc">{{ outcome.description }}</span>
          <button class="icon-btn danger" @click="removeSceneOutcome(outcome.id)"><Trash2 :size="12" /></button>
        </div>

        <div v-if="addingOutcome" class="outcome-add-form">
          <input v-model="newSceneOutcomeTitle" class="outcome-form-input" placeholder="Outcome title..." />
          <input v-model="newSceneOutcomeDesc" class="outcome-form-input" placeholder="Description (optional)..." />
          <div class="outcome-add-actions">
            <button class="save-btn" @click="addSceneOutcomeEntry">Add</button>
            <button class="cancel-edit-btn" @click="addingOutcome = false">Cancel</button>
          </div>
        </div>
        <button v-else class="add-outcome-btn" @click="addingOutcome = true">
          <Plus :size="12" /> Add Outcome
        </button>
      </section>

      <!-- Edit beat overlay -->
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
                <button class="cancel-edit-btn" @click="editingBeat = null">Cancel</button>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>

      <!-- Attachments -->
      <div v-if="entity.data.image" class="attachments">
        <div class="section-header">Attachments</div>
        <a :href="`/api/vault/scene/${slug}/image/${entity.data.image}`" target="_blank" class="attachment-item">
          <img :src="`/api/vault/scene/${slug}/image/${entity.data.image}`" :alt="String(entity.data.image)" />
          <span class="attachment-name">{{ entity.data.image }}</span>
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.entity-detail { padding: 28px 32px; }

/* Topbar */
.back-link {
  position: absolute; left: 20px; top: 50%; transform: translateY(-50%);
  display: inline-flex; align-items: center;
  color: var(--accent); text-decoration: none;
  transition: opacity var(--transition-fast);
}
.back-link:hover { opacity: 0.7; text-decoration: none; }

/* Page actions */
.page-actions {
  display: flex; justify-content: flex-end;
  gap: 12px; margin-bottom: 8px;
}
.btn-action {
  font-size: 11px; color: var(--text-muted); text-decoration: none;
  padding: 4px 0; background: none; border: none;
  display: inline-flex; align-items: center; gap: 4px; cursor: pointer;
  transition: color var(--transition-fast);
}
.btn-action:hover { color: var(--accent); text-decoration: none; }
.btn-delete:hover { color: var(--red); }

/* Hero header */
.hero {
  text-align: center;
  padding: 12px 0 24px;
  position: relative;
  margin-bottom: 28px;
}
.hero-type {
  font-family: var(--font-display);
  font-size: 10px; text-transform: uppercase;
  letter-spacing: 4px; margin-bottom: 10px;
}
.hero-name {
  font-family: var(--font-display);
  font-size: 36px; font-weight: 400;
  color: var(--text-primary);
  letter-spacing: 1px;
  margin: 0 0 8px;
}
.hero-subtitle {
  font-size: 14px; color: var(--accent);
  letter-spacing: 0.5px;
}
.hero-status {
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 1.5px; margin-top: 10px;
}
.status-alive, .status-active { color: var(--green); }
.status-dead, .status-disbanded, .status-ruined { color: var(--red); }
.status-missing, .status-unknown, .status-hidden { color: var(--purple); }
.status-contested, .status-secret, .status-rising { color: var(--blue); }

.hero-tags {
  font-size: 10px; color: var(--text-muted);
  letter-spacing: 0.5px; margin-top: 8px;
}

.hero-divider {
  position: absolute; bottom: 0;
  left: 10%; right: 10%;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.55), transparent);
}

/* Linked entities */
.linked-entities {
  display: flex; justify-content: center; flex-wrap: wrap;
  gap: 4px 16px; margin-bottom: 20px;
  font-size: 12px;
}
.entity-group {
  display: inline-flex; align-items: center; gap: 5px;
}
.entity-group-icon {
  color: var(--text-muted); opacity: 0.6; flex-shrink: 0;
}
.linked-entity {
  cursor: pointer; transition: opacity var(--transition-fast);
  letter-spacing: 0.3px;
}
.linked-entity:hover { opacity: 0.7; }
.entity-sep {
  color: var(--text-muted); opacity: 0.3;
}

/* Metadata bar */
.metadata-bar {
  display: flex; justify-content: center;
  gap: 40px; margin-bottom: 28px;
  font-size: 11px;
}
.meta-item { text-align: center; }
.meta-label {
  display: block;
  font-family: var(--font-display);
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 1px; color: var(--accent);
  margin-bottom: 3px;
}
.meta-value { color: var(--text-secondary); font-size: 12px; }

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

/* Section headers */
.section-header {
  font-family: var(--font-display);
  font-size: 18px; font-weight: 400;
  color: var(--accent);
  margin-bottom: 12px;
  padding-bottom: 8px;
  position: relative;
}
.section-header::after {
  content: '';
  position: absolute; bottom: 0; left: 0; right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 50%);
}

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
.beat-add-form {
  display: flex;
  gap: 6px;
  margin: 4px 0 8px;
  padding-left: 12px;
  border-left: 2px solid rgba(208, 152, 92, 0.3);
}
.beat-add-input {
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
.beat-add-input:focus { border-color: var(--accent); }
.beat-add-submit {
  background: none;
  border: none;
  color: var(--accent);
  padding: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  opacity: 0.7;
  transition: opacity var(--transition-fast);
}
.beat-add-submit:hover { opacity: 1; }

/* Inline beats group */
.inline-beats-group {
  margin: 6px 0;
  padding-left: 12px;
  border-left: 2px solid rgba(208, 152, 92, 0.2);
}

.edit-beat-item {
  margin-bottom: 4px;
}

.edit-beat-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--accent-bg);
  transition: background var(--transition-fast);
}
.edit-beat-row:hover { background: rgba(208, 152, 92, 0.1); }

.drag-handle { color: var(--text-muted); cursor: grab; flex-shrink: 0; }
.edit-beat-text { flex: 1; font-size: 13px; color: var(--text-primary); }

.icon-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 2px;
  border-radius: 3px;
  flex-shrink: 0;
}
.icon-btn:hover { color: var(--text-primary); }
.icon-btn.danger:hover { color: var(--red); }

.edit-beat-outcomes {
  display: flex; flex-wrap: wrap; gap: 4px;
  margin-top: 4px; padding-left: 26px;
}
.outcome-tag {
  font-size: 11px;
  padding: 2px 8px;
  background: var(--bg-tertiary);
  border-radius: 3px;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.outcome-remove {
  background: none; border: none; color: var(--text-muted);
  cursor: pointer; font-size: 13px; padding: 0; line-height: 1;
}
.outcome-remove:hover { color: var(--red); }

.edit-beat-outcome-add {
  margin-top: 3px; padding-left: 26px;
}
.outcome-input {
  width: 100%;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 3px;
  color: var(--text-primary);
  font-size: 11px;
  padding: 3px 8px;
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
}
.outcome-input:focus { border-color: var(--accent); background: var(--bg-tertiary); }

/* Scene outcomes */
.outcomes-section {
  margin-top: 24px;
  padding-top: 24px;
  position: relative;
}
.outcomes-section::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.25), transparent 70%);
}
.outcomes-title {
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 400;
  color: var(--accent);
  margin: 0 0 4px;
}
.outcomes-hint { font-size: 12px; color: var(--text-muted); margin: 0 0 10px; }

.outcome-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
}
.outcome-item-title { font-size: 13px; color: var(--text-primary); flex: 1; }
.outcome-item-desc { font-size: 11px; color: var(--text-muted); }

.outcome-add-form { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
.outcome-add-form .outcome-form-input {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 5px 8px;
  background: var(--bg-tertiary);
  color: var(--text-primary);
  font-size: 12px;
  font-family: inherit;
  outline: none;
}
.outcome-add-form .outcome-form-input:focus { border-color: var(--accent); }
.outcome-add-actions { display: flex; gap: 6px; }
.save-btn {
  background: none;
  border: none;
  color: var(--accent);
  font-size: 11px;
  padding: 4px 10px;
  cursor: pointer;
}
.save-btn:hover { text-decoration: underline; }
.cancel-edit-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 11px;
  padding: 4px 10px;
  cursor: pointer;
}

.add-outcome-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 12px;
  padding: 8px 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 5px;
  transition: color var(--transition-fast);
}
.add-outcome-btn:hover { color: var(--accent); }

/* Edit overlay */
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
</style>
