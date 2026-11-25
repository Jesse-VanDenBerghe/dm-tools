<script setup lang="ts">
import { Plus, Search } from '@lucide/vue'
import { isEncounterEntityType } from '~/utils/encounter'

const route = useRoute()
const api = useApi()
const entityType = route.params.type as string
const entityColor = useEntityColor(entityType)

const { images: tokens } = useTokenImages(entityType === 'npc' ? 'npc_token' : 'adversary_token')
const { data: entities } = await useAsyncData(`entities-${entityType}`, () =>
  api.get<Array<{ data: Record<string, unknown>; body?: string; slug: string; image?: string | null }>>(`/api/vault/entities?type=${entityType}`)
)

const typeLabels: Record<string, string> = {
  npc: 'NPCs',
  location: 'Locations',
  faction: 'Factions',
  item: 'Items',
  lore: 'Lore',
  scene: 'Scenes',
  pc: 'PCs',
  adversary: 'Adversaries',
  environment: 'Environments',
}

const singularLabels: Record<string, string> = {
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
  pc: ['player', 'class'],
  adversary: ['role'],
  environment: ['environmentType'],
}

const searchQuery = ref('')
const filteredEntities = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  return (entities.value ?? []).filter(entity =>
    !query || `${String(entity.data.name ?? entity.slug)} ${getSubtitle(entity.data)} ${entity.body ?? ''}`.toLowerCase().includes(query),
  )
})

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function getSubtitle(data: Record<string, unknown>): string {
  if (isEncounterEntityType(entityType)) {
    return [
      data.tier !== undefined ? `Tier ${data.tier}` : '',
      String(data.role ?? data.environmentType ?? ''),
      data.difficulty !== undefined ? `Difficulty ${data.difficulty}` : '',
    ].filter(Boolean).join(' · ')
  }
  const fields = subtitleFields[entityType] ?? []
  const parts = fields.map(f => data[f]).filter(Boolean).map(v => entityType === 'scene' ? capitalize(String(v)) : String(v))
  return parts.join(' · ')
}

function stripWikilinks(text: string): string {
  return text.replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, '$2')
}

function getExcerpt(body?: string): string {
  if (!body) return ''
  let text = body
    .replace(/^#{1,6}\s+.*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^>\s?.*/gm, '')
    .replace(/^[-*]\s/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim()
  text = stripWikilinks(text)
  if (text.length > 120) text = text.slice(0, 120).replace(/\s+\S*$/, '') + '...'
  return text
}
</script>

<template>
  <div class="entity-list-page">
    <Teleport to="#page-title">
      <h1 class="topbar-h1" :style="{ color: entityColor.color }">{{ typeLabels[entityType] ?? entityType }}</h1>
    </Teleport>

    <p v-if="isEncounterEntityType(entityType)" class="library-description">Prepare reusable stat blocks and features. Attach them to scenes or pull session copies into an encounter.</p>
    <div class="roster-toolbar">
      <div class="search-field">
        <Search :size="14" class="search-icon" />
        <input
          v-model="searchQuery"
          type="text"
          class="search-input"
          :placeholder="`Search ${typeLabels[entityType]?.toLowerCase() ?? 'entities'}...`"
        />
      </div>
      <NuxtLink :to="`/world/${entityType}/new`" class="btn-new" :style="{ color: entityColor.color }">
        <Plus :size="14" /> New {{ singularLabels[entityType] ?? entityType }}
      </NuxtLink>
    </div>

    <div v-if="filteredEntities.length" class="entity-roster">
      <NuxtLink
        v-for="e in filteredEntities"
        :key="e.slug"
        :to="`/world/${entityType}/${e.slug}`"
        class="roster-entry"
        :class="{ 'has-thumb': entityType === 'scene' || entityType === 'adversary' || entityType === 'npc' }"
      >
        <div v-if="entityType === 'scene'" class="roster-thumb">
          <img v-if="e.image" :src="e.image" alt="" loading="lazy" />
        </div>
        <TokenAvatar v-if="entityType === 'adversary' || entityType === 'npc'" :image="tokens[e.slug]" :size="44" side="adversary"><span class="token-spacer" /></TokenAvatar>
        <div class="roster-body">
        <div class="roster-top">
          <span class="roster-name">{{ e.data.name }}</span>
          <span v-if="e.data.status" class="roster-status" :class="`status-${e.data.status}`">{{ e.data.status }}</span>
        </div>
        <div v-if="getSubtitle(e.data)" class="roster-subtitle">{{ getSubtitle(e.data) }}</div>
        <div v-if="getExcerpt(e.body)" class="roster-excerpt">{{ getExcerpt(e.body) }}</div>
        <div v-if="e.data.tags && (e.data.tags as string[]).length" class="roster-tags">
          {{ (e.data.tags as string[]).join(', ') }}
        </div>
        </div>
      </NuxtLink>
    </div>
    <p v-else-if="searchQuery.trim()" class="empty-state">No {{ typeLabels[entityType]?.toLowerCase() ?? 'entities' }} match your search.</p>
    <div v-else class="empty-state" @click="navigateTo(`/world/${entityType}/new`)">
      <Plus :size="14" />
      <span>Create your first {{ singularLabels[entityType]?.toLowerCase() ?? 'entity' }}</span>
    </div>
  </div>
</template>

<style scoped>
.entity-list-page { padding: 28px 32px; }
.topbar-h1 { font-family: var(--font-display); font-size: 20px; font-weight: 400; margin: 0; }
.library-description { margin-bottom: 16px; color: var(--text-secondary); font-size: 12px; }

.entity-roster { display: flex; flex-direction: column; }
.roster-entry {
  display: flex; flex-direction: column; gap: 2px;
  padding: 18px 8px;
  text-decoration: none; color: inherit;
  position: relative;
  transition: background var(--transition-fast);
}
.roster-entry::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 80%);
}
.roster-entry:hover { background: var(--accent-bg); text-decoration: none; }
.token-spacer { flex: 0 0 44px; }
.roster-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.roster-entry.has-thumb { flex-direction: row; align-items: center; gap: 16px; }
.roster-thumb {
  flex: 0 0 clamp(96px, 12vw, 160px); aspect-ratio: 16 / 9;
  border-radius: var(--radius-sm, 4px); overflow: hidden;
  background: linear-gradient(135deg, rgba(208, 152, 92, 0.12), transparent);
}
.roster-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }

.roster-top {
  display: flex; align-items: baseline; gap: 10px;
}
.roster-name {
  font-family: var(--font-display); font-size: 17px; font-weight: 400;
  color: var(--text-primary);
}
.roster-status {
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 1px; flex-shrink: 0;
}
.status-alive, .status-active { color: var(--green); }
.status-dead, .status-disbanded, .status-ruined { color: var(--red); }
.status-missing, .status-unknown, .status-hidden { color: var(--purple); }
.status-contested, .status-secret, .status-rising { color: var(--blue); }
.roster-subtitle {
  font-size: 12px; color: var(--accent); opacity: 0.7;
}
.roster-excerpt {
  font-size: 12px; color: var(--text-muted); line-height: 1.5;
  margin-top: 4px;
}
.roster-tags {
  font-size: 10px; color: var(--text-muted); margin-top: 4px; opacity: 0.5;
}

.roster-toolbar {
  display: flex; align-items: center; gap: 12px; margin-bottom: 16px;
}
.search-field {
  position: relative; width: 280px;
}
.search-icon {
  position: absolute; left: 0; top: 50%; transform: translateY(-50%);
  color: var(--accent); opacity: 0.4; pointer-events: none;
  transition: opacity var(--transition-fast);
}
.search-field:focus-within .search-icon { opacity: 0.8; }
.search-input {
  width: 100%; padding: 6px 8px 6px 22px;
  background: none; border: none;
  border-bottom: 1px solid rgba(208, 152, 92, 0.2);
  border-radius: 0; color: var(--text-primary); font-size: 13px;
  transition: border-color var(--transition-fast);
}
.search-input:focus {
  outline: none;
  border-bottom-color: rgba(208, 152, 92, 0.5);
  box-shadow: none;
}
.search-input::placeholder { color: var(--text-muted); }
.btn-new {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 0; font-size: 13px; font-weight: 500;
  text-decoration: none; cursor: pointer; white-space: nowrap;
  background: none; border: none;
  transition: opacity var(--transition-fast);
  opacity: 0.7;
}
.btn-new:hover { opacity: 1; text-decoration: none; }

.empty-state {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 32px; border: 1px dashed var(--border); border-radius: var(--radius-lg);
  color: var(--text-muted); font-size: 13px; cursor: pointer;
  transition: border-color var(--transition-fast), color var(--transition-fast);
}
.empty-state:hover { border-color: var(--accent); color: var(--accent); }
</style>
