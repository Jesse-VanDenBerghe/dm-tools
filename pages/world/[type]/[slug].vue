<script setup lang="ts">
import { ArrowLeft, ExternalLink, Trash2, ImagePlus, Loader2, Swords } from '@lucide/vue'
import { ENCOUNTER_STAT_FIELDS, NPC_STAT_FIELDS, isEncounterEntityType, npcStatBlock } from '~/utils/encounter'

const route = useRoute()
const router = useRouter()
const api = useApi()
const entityType = route.params.type as string
const encounterType = computed(() => isEncounterEntityType(entityType) ? entityType : null)
const slug = route.params.slug as string
const entityColor = useEntityColor(entityType)
const tokenOwner = entityType === 'adversary' ? 'adversary_token' : entityType === 'pc' ? 'pc_token' : entityType === 'npc' ? 'npc_token' : null
const tokenImageKey = ref(0) // bumping it remounts the crop control after an upload/remove
const artUrl = ref<string | null>(null)
const artFailed = ref(false)
async function loadArt() {
  if (!tokenOwner) return
  artFailed.value = false
  try {
    const r = await api.get<{ filename: string | null }>(`/api/table/images?ownerType=${tokenOwner}&ownerRef=${encodeURIComponent(slug)}`)
    artUrl.value = r.filename ? `/api/table/images/${r.filename}` : null
  } catch { artUrl.value = null }
}
onMounted(loadArt)
function onArtChange() { tokenImageKey.value++; loadArt() }

const { data: entity, refresh: refreshEntity, error: entityError } = await useAsyncData(`entity-${entityType}-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; slug: string; obsidianUri?: string }>(`/api/vault/${entityType}/${slug}`)
)

const { groupedEntities, entityLinkColor, openEntity } = useWikilinks(entity)

const typeLabels: Record<string, string> = {
  npc: 'NPC',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  scene: 'Scene',
  pc: 'PC',
  adversary: 'Adversary',
  environment: 'Environment',
}

const subtitleFields: Record<string, string[]> = {
  npc: ['role', 'race'],
  location: ['type', 'region'],
  faction: ['factionType'],
  item: ['type', 'rarity'],
  lore: ['category'],
  scene: ['sceneType'],
  pc: ['player', 'class', 'subclass'],
  adversary: ['role'],
  environment: ['environmentType'],
}

const pcStatFields = new Set([
  'level', 'evasion', 'armor_score', 'armor_slots',
  'max_hp', 'max_stress', 'threshold_major', 'threshold_severe',
  'max_hope', 'current_hope', 'hope', 'proficiency',
  'agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge',
])
const hiddenFields = new Set(['name', 'slug', 'status', 'tags', 'image', ...Object.values(subtitleFields).flat(), ...(entityType === 'pc' ? pcStatFields : []), ...(encounterType.value ? ENCOUNTER_STAT_FIELDS : [])])
const npcStats = computed(() => entityType === 'npc' && entity.value ? npcStatBlock({ ...entity.value.data, slug }) : null)
const editingNpcStats = ref(false)
const editingTemplate = ref(false)
const savingTemplate = ref(false)
const templateError = ref('')

async function saveTemplate(input: { data: Record<string, unknown>; body: string }) {
  savingTemplate.value = true
  templateError.value = ''
  try {
    if (entityType === 'npc') {
      // Only the stat fields go in, `role` as `combatRole`; the NPC's own fields and body stay as they are.
      const stats = Object.fromEntries(Object.entries(input.data).filter(([key]) => NPC_STAT_FIELDS.has(key) && key !== 'role'))
      await api.put(`/api/vault/npc/${encodeURIComponent(slug)}`, { data: { ...stats, combatRole: input.data.role } })
    } else {
      await api.put(`/api/vault/${entityType}/${encodeURIComponent(slug)}`, { data: input.data, content: input.body })
    }
    await refreshEntity()
    if (entityError.value) throw entityError.value
    editingTemplate.value = false
    editingNpcStats.value = false
  } catch (cause) {
    templateError.value = cause instanceof Error ? cause.message : 'Could not save the prepared entry.'
  } finally {
    savingTemplate.value = false
  }
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function getSubtitle(): string {
  if (!entity.value) return ''
  const fields = subtitleFields[entityType] ?? []
  const parts = fields.map(f => entity.value!.data[f]).filter(Boolean).map(v => entityType === 'scene' ? capitalize(String(v)) : String(v))
  return parts.join(' · ')
}

function hasWikilink(value: unknown): boolean {
  const str = String(Array.isArray(value) ? value.join(', ') : value ?? '')
  return /\[\[/.test(str)
}

function getMetadataFields(): Array<{ key: string; value: string }> {
  if (!entity.value) return []
  return Object.entries(entity.value.data)
    .filter(([key]) => !hiddenFields.has(key) && !(npcStats.value && NPC_STAT_FIELDS.has(key)))
    .filter(([, value]) => value != null && value !== '')
    .filter(([, value]) => !hasWikilink(value))
    .map(([key, value]) => ({
      key,
      value: String(Array.isArray(value) ? value.join(', ') : value),
    }))
}

function onPcUpdated(updated: Record<string, unknown>) {
  if (entity.value) entity.value.data = updated
}

const imageInputRef = ref<HTMLInputElement | null>(null)
const uploading = ref(false)

function triggerImageUpload() {
  imageInputRef.value?.click()
}

async function onImageSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  uploading.value = true
  try {
    const formData = new FormData()
    formData.append('file', file)

    const uploadResult = await $fetch<{ id: string; filename: string }>('/api/ai/upload', {
      method: 'POST',
      body: formData,
    })

    await api.post(`/api/vault/entities/${entityType}/${slug}/attach-image`, {
      uploadId: uploadResult.id,
      filename: uploadResult.filename,
    })

    await refreshNuxtData(`entity-${entityType}-${slug}`)
  }
  catch (err) {
    console.error('Image upload failed:', err)
  }
  finally {
    uploading.value = false
    input.value = ''
  }
}

async function confirmDelete() {
  const name = String(entity.value?.data?.name ?? slug)
  if (!confirm(`Delete "${name}"? This will remove the file from your vault.`)) return
  await api.del(`/api/vault/${entityType}/${slug}`)
  router.push(`/world/${entityType}`)
}
</script>

<template>
  <div class="entity-detail">
    <Teleport to="#page-title">
      <NuxtLink :to="`/world/${entityType}`" class="back-link"><ArrowLeft :size="14" /></NuxtLink>
    </Teleport>

    <div v-if="entity" class="entity-content">
      <div class="page-actions">
        <button v-if="encounterType && !editingTemplate" class="btn-action" @click="editingTemplate = true">Edit stat block</button>
        <button v-if="entityType === 'npc' && !editingNpcStats" class="btn-action" @click="editingNpcStats = true"><Swords :size="13" /> {{ npcStats ? 'Edit stat block' : 'Add stat block' }}</button>
        <button v-if="!entity.data.image" class="btn-action" @click="triggerImageUpload" :disabled="uploading">
          <Loader2 v-if="uploading" :size="13" class="action-spinner" />
          <ImagePlus v-else :size="13" />
          {{ uploading ? 'Uploading...' : 'Add image' }}
        </button>
        <a v-if="entity.obsidianUri" :href="entity.obsidianUri" class="btn-action"><ExternalLink :size="13" /> Obsidian</a>
        <button class="btn-action btn-delete" @click="confirmDelete"><Trash2 :size="13" /> Delete</button>
      </div>
      <!-- Hidden file input for image upload -->
      <input
        ref="imageInputRef"
        type="file"
        accept="image/*"
        class="sr-only"
        @change="onImageSelected"
      />

      <template v-if="editingTemplate && encounterType">
        <EncounterTemplateForm :entity-type="encounterType" :initial-data="entity.data" :initial-body="entity.body" :saving="savingTemplate" submit-label="Save stat block" @submit="saveTemplate" @cancel="editingTemplate = false" />
        <p v-if="templateError" class="template-error" role="alert">{{ templateError }}</p>
      </template>
      <template v-else-if="editingNpcStats">
        <EncounterTemplateForm entity-type="adversary" lock-name :initial-data="npcStats ?? { name: entity.data.name }" :saving="savingTemplate" submit-label="Save stat block" @submit="saveTemplate" @cancel="editingNpcStats = false" />
        <p v-if="templateError" class="template-error" role="alert">{{ templateError }}</p>
      </template>
      <template v-else>
      <!-- Hero header - centered, dramatic -->
      <div class="hero">
        <div class="hero-type" :style="{ color: entityColor.color }">{{ typeLabels[entityType] ?? entityType }}</div>
        <h1 class="hero-name">{{ entity.data.name }}</h1>
        <div v-if="getSubtitle()" class="hero-subtitle">{{ getSubtitle() }}</div>
        <div v-if="entity.data.status" class="hero-status" :class="`status-${entity.data.status}`">&#9679; {{ entity.data.status }}</div>
        <div v-if="entity.data.tags && (entity.data.tags as string[]).length" class="hero-tags">{{ (entity.data.tags as string[]).join(' · ') }}</div>
        <div class="hero-divider" />
      </div>

      <!-- PC stat block -->
      <PcStatBlock
        v-if="entityType === 'pc'"
        :entity-type="entityType"
        :slug="slug"
        :data="entity.data"
        :body="entity.body"
        @updated="onPcUpdated"
      />
      <EncounterStatBlock v-if="encounterType" :entity-type="encounterType" :data="entity.data" />

      <div v-if="tokenOwner" class="token-image">
        <div class="section-header">Art</div>
        <img v-if="artUrl && !artFailed" :src="artUrl" class="art-full" alt="" @error="artFailed = true" />
        <TableImageDrop :owner-type="tokenOwner" :owner-ref="slug" label="Art" :thumb="false" @change="onArtChange" />
        <template v-if="artUrl">
          <div class="token-subheading">Token</div>
          <TokenImageCrop :key="tokenImageKey" :owner-type="tokenOwner" :owner-ref="slug" />
        </template>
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

      <!-- Body content - flowing manuscript -->
      <div v-if="entity.body" class="body-content">
        <WikilinkBody :text="entity.body" />
      </div>

      <EncounterStatBlock v-if="npcStats" class="npc-stat-block" entity-type="adversary" :data="npcStats" />

      <!-- Attachments -->
      <div v-if="entity.data.image" class="attachments">
        <div class="section-header">Attachments</div>
        <a :href="`/api/vault/${entityType}/${slug}/image/${entity.data.image}`" target="_blank" class="attachment-item">
          <img :src="`/api/vault/${entityType}/${slug}/image/${entity.data.image}`" :alt="String(entity.data.image)" />
          <span class="attachment-name">{{ entity.data.image }}</span>
        </a>
      </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.art-full { width: 100%; height: 360px; object-fit: contain; object-position: left; }
.token-subheading { margin-top: 8px; font-size: 12px; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.3px; }
.token-image { display: flex; flex-direction: column; gap: 12px; margin: 16px 0; }
.entity-detail { padding: 28px 32px; }
.template-error { color: var(--red); margin-top: 12px; font-size: 12px; }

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

/* Screen-reader only (hidden file input) */
.sr-only {
  position: absolute; width: 1px; height: 1px;
  padding: 0; margin: -1px; overflow: hidden;
  clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}

.action-spinner { animation: spin 1s linear infinite; }

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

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

.npc-stat-block { margin-top: 32px; }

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
  border-bottom: none;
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

/* Section headers (reused for attachments) */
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
