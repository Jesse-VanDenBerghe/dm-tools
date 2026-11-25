<script setup lang="ts">
import { ArrowLeft, ExternalLink, Trash2, ImagePlus, Loader2, Swords, Pencil, Palette, Ellipsis } from '@lucide/vue'
import { ENCOUNTER_STAT_FIELDS, NPC_STAT_FIELDS, isEncounterEntityType, npcStatBlock } from '~/utils/encounter'
import { ART_OWNER_TYPES, entityTypeForArtOwner } from '~/utils/artOwner'
import { detailFacts, entityFacts, SUBTITLE_FIELDS } from '~/utils/entityFacts'
import { tokenBackground } from '~/utils/tokenCrop'
import { tokenInitials } from '~/utils/tokenInitials'

const route = useRoute()
const router = useRouter()
const api = useApi()
const entityType = route.params.type as string
const encounterType = computed(() => isEncounterEntityType(entityType) ? entityType : null)
const slug = route.params.slug as string
const tokenOwner = artOwnerType(entityType)
const tokenImageKey = ref(0) // bumping it remounts the crop control after an upload/remove
// token art of every owner type, for the rail's linked thumbnails (the banner loads its own)
const tokenSets = Object.fromEntries(ART_OWNER_TYPES.map(o => [o, useTokenImages(o)]))
const banner = ref<{ art: { url: string } | null; refresh: () => void } | null>(null)
const art = computed(() => banner.value?.art ?? null)
const artOpen = ref(false)
const menuOpen = ref(false)
const moreEl = ref<HTMLElement | null>(null)
const closeMenu = (e: MouseEvent) => { if (menuOpen.value && !moreEl.value?.contains(e.target as Node)) menuOpen.value = false }
onMounted(() => document.addEventListener('click', closeMenu))
onBeforeUnmount(() => document.removeEventListener('click', closeMenu))
function onArtChange() { tokenImageKey.value++; banner.value?.refresh() }

const { data: entity, refresh: refreshEntity, error: entityError } = await useAsyncData(`entity-${entityType}-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; slug: string; obsidianUri?: string }>(`/api/vault/${entityType}/${slug}`)
)

const { groupedEntities, entityLinkColor, openEntity, resolvedEntities } = useWikilinks(entity)

function linkedToken(name: string) {
  const r = resolvedEntities.value[name]
  const owner = r && ART_OWNER_TYPES.find(o => entityTypeForArtOwner(o) === r.entityType)
  return owner ? tokenSets[owner]?.images.value[r.slug] : undefined
}

const pcStatFields = ['level', 'evasion', 'armor_score', 'armor_slots', 'max_hp', 'max_stress', 'threshold_major', 'threshold_severe', 'max_hope', 'current_hope', 'hope', 'proficiency', 'agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge']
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

function onPcUpdated(updated: Record<string, unknown>) {
  if (entity.value) entity.value.data = updated
}

const facts = computed(() => entity.value ? entityFacts(entityType, entity.value.data) : [])
const details = computed(() => entity.value
  ? detailFacts(entityType, entity.value.data, [...Object.values(SUBTITLE_FIELDS).flat(), ...pcStatFields, ...ENCOUNTER_STAT_FIELDS, ...NPC_STAT_FIELDS])
  : [])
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
      <EntityBanner ref="banner" :entity-type="entityType" :slug="slug" :data="entity.data" @add-art="artOpen = true">
        <button v-if="tokenOwner" class="btn-action" :aria-expanded="artOpen" @click="artOpen = !artOpen"><Palette :size="13" /> Art &amp; token</button>
        <button v-if="encounterType && !editingTemplate" class="btn-action" @click="editingTemplate = true"><Pencil :size="13" /> Edit stat block</button>
        <button v-if="entityType === 'npc' && !editingNpcStats" class="btn-action" @click="editingNpcStats = true"><Swords :size="13" /> {{ npcStats ? 'Edit stat block' : 'Add stat block' }}</button>
        <div ref="moreEl" class="more" @keydown.esc="menuOpen = false">
          <button class="btn-action" aria-label="More actions" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen"><Ellipsis :size="15" /></button>
          <div v-if="menuOpen" class="more-menu" @click="menuOpen = false">
            <a v-if="entity.obsidianUri" :href="entity.obsidianUri" class="menu-item"><ExternalLink :size="13" /> Obsidian</a>
            <button v-if="!entity.data.image" class="menu-item" :disabled="uploading" @click="triggerImageUpload">
              <Loader2 v-if="uploading" :size="13" class="action-spinner" />
              <ImagePlus v-else :size="13" />
              {{ uploading ? 'Uploading...' : 'Add image' }}
            </button>
            <button class="menu-item menu-delete" @click="confirmDelete"><Trash2 :size="13" /> Delete</button>
          </div>
        </div>
      </EntityBanner>
      <!-- Hidden file input for image upload -->
      <input
        ref="imageInputRef"
        type="file"
        accept="image/*"
        class="sr-only"
        @change="onImageSelected"
      />

      <div v-if="tokenOwner && artOpen" class="art-panel">
        <div class="section-header">Art</div>
        <TableImageDrop :owner-type="tokenOwner" :owner-ref="slug" label="Art" @change="onArtChange" />
        <template v-if="art?.url">
          <div class="token-subheading">Token</div>
          <TokenImageCrop :key="tokenImageKey" :owner-type="tokenOwner" :owner-ref="slug" />
        </template>
      </div>

      <template v-if="editingTemplate && encounterType">
        <EncounterTemplateForm :entity-type="encounterType" :initial-data="entity.data" :initial-body="entity.body" :saving="savingTemplate" submit-label="Save stat block" @submit="saveTemplate" @cancel="editingTemplate = false" />
        <p v-if="templateError" class="template-error" role="alert">{{ templateError }}</p>
      </template>
      <template v-else-if="editingNpcStats">
        <EncounterTemplateForm entity-type="adversary" lock-name :initial-data="npcStats ?? { name: entity.data.name }" :saving="savingTemplate" submit-label="Save stat block" @submit="saveTemplate" @cancel="editingNpcStats = false" />
        <p v-if="templateError" class="template-error" role="alert">{{ templateError }}</p>
      </template>
      <div v-else class="detail-grid">
        <div class="detail-main">
          <EncounterStatBlock v-if="encounterType" class="flat-stats" :entity-type="encounterType" :data="entity.data" />
          <PcStatBlock
            v-if="entityType === 'pc'"
            :entity-type="entityType"
            :slug="slug"
            :data="entity.data"
            :body="entity.body"
            @updated="onPcUpdated"
          />

          <div v-if="entity.body" class="body-content">
            <WikilinkBody :text="entity.body" />
          </div>

          <EncounterStatBlock v-if="npcStats" class="npc-stat-block flat-stats" entity-type="adversary" :data="npcStats" />

          <!-- Attachments -->
          <div v-if="entity.data.image" class="attachments">
            <div class="section-header">Attachments</div>
            <a :href="`/api/vault/${entityType}/${slug}/image/${entity.data.image}`" target="_blank" class="attachment-item">
              <img :src="`/api/vault/${entityType}/${slug}/image/${entity.data.image}`" :alt="String(entity.data.image)" />
              <span class="attachment-name">{{ entity.data.image }}</span>
            </a>
          </div>
        </div>

        <aside v-if="facts.length || details.length || groupedEntities.length" class="rail">
          <dl v-if="facts.length" class="rail-facts">
            <div v-for="fact in facts" :key="fact.label" class="fact">
              <dt>{{ fact.label }}</dt>
              <dd>{{ fact.value }}</dd>
            </div>
          </dl>
          <div v-if="details.length" class="rail-linked">
            <div class="rail-label">Details</div>
            <dl class="rail-facts">
              <div v-for="fact in details" :key="fact.label" class="fact">
                <dt>{{ fact.label }}</dt>
                <dd>{{ fact.value }}</dd>
              </div>
            </dl>
          </div>
          <div v-if="groupedEntities.length" class="rail-linked">
            <div class="rail-label">Linked</div>
            <div v-for="group in groupedEntities" :key="group.type" class="entity-group">
              <button v-for="name in group.entities" :key="name" type="button" class="linked-entity" @click="openEntity(name)">
                <span class="thumb" :style="tokenBackground(linkedToken(name))">
                  <template v-if="!linkedToken(name)">{{ tokenInitials(name) }}</template>
                </span>
                <span class="linked-name" :style="{ color: entityLinkColor(name) }">{{ name }}</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  </div>
</template>

<style scoped>
.token-subheading { margin-top: 8px; font-size: 12px; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.3px; }
.art-panel { display: flex; flex-direction: column; gap: 12px; margin: 8px 0 20px; padding-left: 12px; border-left: 1px solid rgba(208, 152, 92, 0.3); }
.entity-detail { --pad-x: 32px; --pad-y: 28px; padding: var(--pad-y) var(--pad-x); }
.template-error { color: var(--red); margin-top: 12px; font-size: 12px; }

/* Topbar */
.back-link {
  position: absolute; left: 20px; top: 50%; transform: translateY(-50%);
  display: inline-flex; align-items: center;
  color: var(--accent); text-decoration: none;
  transition: opacity var(--transition-fast);
}
.back-link:hover { opacity: 0.7; text-decoration: none; }

/* Actions */
.btn-action {
  font-size: 11px; color: var(--text-muted); text-decoration: none;
  padding: 4px 0; background: none; border: none;
  display: inline-flex; align-items: center; gap: 4px; cursor: pointer;
  transition: color var(--transition-fast);
}
.btn-action:hover { color: var(--accent); text-decoration: none; }
.more { position: relative; }
.more-menu { position: absolute; right: 0; top: 100%; z-index: 5; display: flex; flex-direction: column; gap: 2px; min-width: 140px; padding: 6px 0; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-md); }
.menu-item { display: flex; align-items: center; gap: 6px; padding: 5px 12px; font-size: 12px; color: var(--text-secondary); background: none; border: none; text-decoration: none; cursor: pointer; text-align: left; }
.menu-item:hover { color: var(--accent); background: var(--accent-bg); text-decoration: none; }
.menu-delete:hover { color: var(--red); }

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

/* Two columns */
.detail-grid { display: grid; grid-template-columns: minmax(0, 1fr) 220px; gap: 40px; align-items: start; }
.detail-main { min-width: 0; }
.rail { padding-left: 20px; border-left: 1px solid var(--border); display: flex; flex-direction: column; gap: 22px; }
.rail-facts { margin: 0; display: flex; flex-direction: column; gap: 12px; }
.fact dt, .rail-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; color: var(--text-muted); margin-bottom: 2px; }
.fact dd { margin: 0; font-size: 13px; color: var(--text-primary); }
.rail-linked { display: flex; flex-direction: column; gap: 6px; }
.rail-label { margin-bottom: 4px; }
.entity-group { display: flex; flex-direction: column; gap: 6px; }
.linked-entity { display: flex; align-items: center; gap: 8px; padding: 0; background: none; border: none; cursor: pointer; text-align: left; font-size: 13px; transition: opacity var(--transition-fast); }
.linked-entity:hover { opacity: 0.7; }
.thumb {
  flex-shrink: 0; width: 20px; height: 20px; border-radius: 50%; background-color: var(--accent-bg); border: 1px solid var(--border);
  display: inline-flex; align-items: center; justify-content: center; font-size: 8px; color: var(--text-muted);
}
@media (max-width: 900px) {
  .detail-grid { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .rail { padding-left: 0; border-left: none; border-top: 1px solid var(--border); padding-top: 16px; }
}
@media (max-width: 600px) {
  .entity-detail { --pad-x: 16px; }
}

/* Stat blocks lose their card look on this page */
.flat-stats { margin-bottom: 24px; }
.flat-stats :deep(header) { display: none; }
.flat-stats.encounter-stat-block { padding: 0; border: none; background: none; }
.flat-stats :deep(.stats) { display: flex; flex-wrap: wrap; gap: 6px 28px; border: none; background: none; }
.flat-stats :deep(.stats > div) { padding: 0; background: none; }
.flat-stats :deep(.stats dt) { font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; color: var(--text-muted); }
.flat-stats :deep(.stats dd) { font-size: 20px; }
.npc-stat-block { margin-top: 32px; margin-bottom: 0; }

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
.body-content :deep(.wikilink-body h2:first-child) { margin-top: 0; }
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

/* Section headers (art panel, attachments) */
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
