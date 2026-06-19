<script setup lang="ts">
import { ArrowLeft, ExternalLink, Trash2, Users, MapPin, Shield, Sword, ScrollText, Clapperboard } from '@lucide/vue'
import type { FunctionalComponent } from 'vue'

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
const entityType = route.params.type as string
const slug = route.params.slug as string
const entityColor = useEntityColor(entityType)

const { data: entity } = await useAsyncData(`entity-${entityType}-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; slug: string; obsidianUri?: string }>(`/api/vault/${entityType}/${slug}`)
)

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

const typeLabels: Record<string, string> = {
  npc: 'NPC',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  scene: 'Scene',
}

const subtitleFields: Record<string, string[]> = {
  npc: ['role', 'race'],
  location: ['type', 'region'],
  faction: ['factionType'],
  item: ['type', 'rarity'],
  lore: ['category'],
  scene: ['sceneType'],
}

const hiddenFields = new Set(['name', 'slug', 'status', 'tags', ...Object.values(subtitleFields).flat()])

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
        <a v-if="entity.obsidianUri" :href="entity.obsidianUri" class="btn-action"><ExternalLink :size="13" /> Obsidian</a>
        <button class="btn-action btn-delete" @click="confirmDelete"><Trash2 :size="13" /> Delete</button>
      </div>
      <!-- Hero header - centered, dramatic -->
      <div class="hero">
        <div class="hero-type" :style="{ color: entityColor.color }">{{ typeLabels[entityType] ?? entityType }}</div>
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

      <!-- Body content - flowing manuscript -->
      <div v-if="entity.body" class="body-content">
        <WikilinkBody :text="entity.body" />
      </div>

      <!-- Attachments -->
      <div v-if="entity.data.image" class="attachments">
        <div class="section-header">Attachments</div>
        <a :href="`/api/vault/${entityType}/${slug}/image/${entity.data.image}`" target="_blank" class="attachment-item">
          <img :src="`/api/vault/${entityType}/${slug}/image/${entity.data.image}`" :alt="String(entity.data.image)" />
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
