<script setup lang="ts">
import { Plus, Search } from '@lucide/vue'
import { isEncounterEntityType } from '~/utils/encounter'
import { SCENE_TYPE_COLORS } from '~/types/entities'
import type { TokenCrop } from '~/server/utils/db'
import { stripBackground } from '~/utils/tokenCrop'
import { tokenInitials } from '~/utils/tokenInitials'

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

const isArtType = entityType === 'adversary' || entityType === 'npc' || entityType === 'scene'

const rosterEl = ref<HTMLElement | null>(null)
const strip = ref({ w: 0, h: 0 })
let ro: ResizeObserver | undefined
function measureStrip() {
  const el = rosterEl.value?.querySelector<HTMLElement>('.art-strip')
  if (el) strip.value = { w: el.clientWidth, h: el.clientHeight }
}
onMounted(() => {
  ro = new ResizeObserver(measureStrip)
  if (rosterEl.value) ro.observe(rosterEl.value)
  measureStrip()
})
onBeforeUnmount(() => ro?.disconnect())

type Row = { slug: string; image?: string | null }
// scenes carry a plain image and no token crop; the others use the token image
function artImage(e: Row): { url: string; crop: TokenCrop | null } | null {
  if (entityType === 'scene') return e.image ? { url: e.image, crop: null } : null
  return tokens.value[e.slug] ?? null
}

function artStyle(e: Row) {
  const t = artImage(e)
  if (!t?.url) return {}
  const pos = entityType === 'scene' ? 'center' : 'center 25%'
  const bg = strip.value.w && strip.value.h ? stripBackground(t.crop, strip.value.w, strip.value.h, pos) : { backgroundSize: 'cover', backgroundPosition: pos }
  return { backgroundImage: `url("${t.url}")`, ...bg }
}

function chipStyle(data: Record<string, unknown>) {
  const c = entityType === 'scene' ? SCENE_TYPE_COLORS[String(data.sceneType)] : undefined
  return c ? { color: c, borderColor: `color-mix(in srgb, ${c} 40%, transparent)` } : {}
}

function artChip(data: Record<string, unknown>): string {
  if (entityType === 'scene') return data.sceneType ? capitalize(String(data.sceneType)) : ''
  if (entityType === 'adversary') return data.role ? String(data.role) : ''
  return data.combatRole ? `NPC · ${data.combatRole}` : ''
}

function artMeta(data: Record<string, unknown>): string {
  if (entityType === 'scene') return data.status ? capitalize(String(data.status)) : ''
  const parts = entityType === 'adversary'
    ? [data.tier !== undefined && `Tier ${data.tier}`, data.difficulty !== undefined && `Difficulty ${data.difficulty}`, data.maxHp !== undefined && `${data.maxHp} HP`]
    : [data.location, data.disposition]
  return parts.filter(Boolean).join(' · ')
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

    <div v-if="filteredEntities.length" ref="rosterEl" class="entity-roster">
      <NuxtLink
        v-for="e in filteredEntities"
        :key="e.slug"
        :to="`/world/${entityType}/${e.slug}`"
        class="roster-entry"
        :class="{ 'art-entry': isArtType }"
      >
        <template v-if="isArtType">
          <div class="art-strip" :class="{ 'no-art': !artImage(e)?.url }" :style="artStyle(e)">
            <span v-if="!artImage(e)?.url" class="art-initials">{{ tokenInitials(String(e.data.name ?? e.slug)) }}</span>
          </div>
          <div class="art-text">
            <div class="art-top">
              <span class="art-name">{{ e.data.name }}</span>
              <span v-if="artChip(e.data)" class="art-chip" :class="{ 'art-chip-accent': entityType === 'npc' }" :style="chipStyle(e.data)">{{ artChip(e.data) }}</span>
            </div>
            <div v-if="artMeta(e.data)" class="art-meta">{{ artMeta(e.data) }}</div>
            <div v-if="getExcerpt(e.body)" class="art-excerpt">{{ getExcerpt(e.body) }}</div>
          </div>
        </template>
        <div v-else class="roster-body">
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
.roster-entry.art-entry { --art-row-h: 144px; min-height: var(--art-row-h); padding: 0 8px; overflow: hidden; justify-content: center; }
.art-strip {
  position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--art-row-h) * 3.6);
  background-size: cover; background-repeat: no-repeat;
  -webkit-mask-image: linear-gradient(to right, #000 35%, transparent);
  mask-image: linear-gradient(to right, #000 35%, transparent);
}
.art-strip.no-art { background-color: var(--accent-bg); }
.art-initials { position: absolute; left: 30%; top: 50%; transform: translate(-50%, -50%); font-family: var(--font-display); font-size: 56px; line-height: 1; color: var(--text-muted); }
.art-text { position: relative; margin-left: calc(var(--art-row-h) * 2.7); padding: 14px 0; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.art-top { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.art-name { font-family: var(--font-display); font-size: 19px; font-weight: 400; color: var(--text-primary); }
.art-chip {
  font-size: 10px; padding: 1px 7px; border: 1px solid var(--border); border-radius: 999px;
  color: var(--text-secondary); white-space: nowrap; flex-shrink: 0;
}
.art-chip-accent { color: var(--accent); border-color: rgba(208, 152, 92, 0.35); }
@media (max-width: 600px) {
  .art-strip { width: 45%; }
  .art-text { margin-left: 32%; }
}
.art-meta { font-size: 12px; color: var(--accent); }
.art-excerpt { font-size: 12px; color: var(--text-secondary); display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.roster-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }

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
