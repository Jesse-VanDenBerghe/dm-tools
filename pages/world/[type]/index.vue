<script setup lang="ts">
import { CalendarClock, Plus, Search } from '@lucide/vue'
import { isEncounterEntityType } from '~/utils/encounter'
import { SCENE_TYPE_COLORS } from '~/types/entities'
import type { TokenCrop } from '~/server/utils/db'
import { stripBackground } from '~/utils/tokenCrop'
import { applyPill, distinctStatuses, groupByLocation, tagCounts, type ListPill } from '~/utils/entityList'
import { tokenInitials } from '~/utils/tokenInitials'

const route = useRoute()
const api = useApi()
const entityType = route.params.type as string
const entityColor = useEntityColor(entityType)

const { images: tokens } = useTokenImages(entityType === 'npc' ? 'npc_token' : entityType === 'pc' ? 'pc_token' : 'adversary_token')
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
const pill = ref<ListPill>('all')
const groupMode = ref<'location' | 'none'>('none')
const pillKey = `dm-list-pill-${entityType}`
const groupKey = 'dm-list-group-npc'
onMounted(() => {
  try {
    const p = localStorage.getItem(pillKey)
    if (p === 'all' || p === 'noart' || (p === 'fight' && entityType === 'npc')) pill.value = p
    if (entityType === 'npc' && localStorage.getItem(groupKey) === 'location') groupMode.value = 'location'
  } catch { /* storage unavailable */ }
})
watch(pill, v => { try { localStorage.setItem(pillKey, v) } catch { /* storage unavailable */ } })
watch(groupMode, v => { try { localStorage.setItem(groupKey, v) } catch { /* storage unavailable */ } })

// only types with art get pills; "All" alone would be noise
const tagFilter = ref('')
const statusFilter = ref('')
const nextOnly = ref(false)
const filtersKey = `dm-list-filters-${entityType}`
type NextEntities = { label: string; scenes: string[]; adversaries: string[]; environments: string[]; npcs: string[] }
const nextSession = ref<NextEntities | null>(null)
const nextSlugs = computed(() => {
  const n = nextSession.value
  const list = n && ({ scene: n.scenes, adversary: n.adversaries, environment: n.environments, npc: n.npcs } as Record<string, string[]>)[entityType]
  return list ? new Set(list) : null
})
onMounted(async () => {
  try {
    const f = JSON.parse(localStorage.getItem(filtersKey) ?? '{}')
    tagFilter.value = typeof f.tag === 'string' ? f.tag : ''
    statusFilter.value = typeof f.status === 'string' ? f.status : ''
    nextOnly.value = f.next === true
  } catch { /* storage unavailable or corrupt */ }
  try {
    if (['scene', 'adversary', 'environment', 'npc'].includes(entityType)) nextSession.value = await api.get<NextEntities | null>('/api/sessions/next/entities')
  } catch { /* no next session */ }
})
watch([tagFilter, statusFilter, nextOnly], () => {
  try { localStorage.setItem(filtersKey, JSON.stringify({ tag: tagFilter.value, status: statusFilter.value, next: nextOnly.value })) } catch { /* storage unavailable */ }
})
const tags = computed(() => tagCounts(entities.value ?? []))
const statuses = computed(() => { const s = distinctStatuses(entities.value ?? []); return s.length > 1 ? s : [] })
// a stored value that no longer exists counts as Any
const activeTag = computed(() => tags.value.some(t => t.tag === tagFilter.value) ? tagFilter.value : '')
const activeStatus = computed(() => statuses.value.includes(statusFilter.value) ? statusFilter.value : '')
const nextActive = computed(() => nextOnly.value && !!nextSlugs.value)

const pills = computed<Array<{ id: ListPill; label: string }>>(() => !isArtType ? [] : [
  { id: 'all', label: 'All' },
  ...(entityType === 'npc' ? [{ id: 'fight' as const, label: 'Can fight' }] : []),
  { id: 'noart', label: 'No art' },
])

const filteredEntities = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  const matched = (entities.value ?? []).filter(entity =>
    !query || `${String(entity.data.name ?? entity.slug)} ${getSubtitle(entity.data)} ${entityType === 'npc' ? `${entity.data.location ?? ''} ${entity.data.disposition ?? ''}` : ''} ${entity.body ?? ''}`.toLowerCase().includes(query),
  )
  const piled = isArtType ? applyPill(matched, pill.value, e => !!artImage(e)?.url) : matched
  return piled.filter(e =>
    (!activeTag.value || (Array.isArray(e.data.tags) && e.data.tags.map(String).includes(activeTag.value)))
    && (!activeStatus.value || String(e.data.status) === activeStatus.value)
    && (!nextActive.value || nextSlugs.value!.has(e.slug)),
  )
})

function npcLocation(data: Record<string, unknown>): string {
  return data.location ? stripWikilinks(String(data.location)) : ''
}

const sections = computed(() =>
  entityType === 'npc' && groupMode.value === 'location'
    ? groupByLocation(filteredEntities.value, e => npcLocation(e.data))
    : [{ label: '', items: filteredEntities.value }],
)

const heading = computed(() => {
  const all = entities.value ?? []
  const withArt = all.filter(e => artImage(e)?.url).length
  const count = `${all.length} ${entityType === 'pc' ? 'characters' : typeLabels[entityType]?.toLowerCase() ?? 'entries'}`
  const parts = entityType === 'npc'
    ? [`${all.length} people`, `${all.filter(e => e.data.combatRole).length} can fight`, `${withArt} with art`]
    : isArtType ? [count, `${withArt} with art`] : [count]
  return parts.filter((p, i) => i === 0 || !p.startsWith('0 ')).join(' · ')
})
const backdrop = computed(() => (entities.value ?? []).map(e => artImage(e)?.url).filter(Boolean).slice(0, 4) as string[])
const { request: campaignRegistry } = useCampaignRegistry()
const campaignName = computed(() => {
  const reg = campaignRegistry.data.value
  return reg?.campaigns?.find(c => String(c.id) === reg.settings?.active_campaign_id)?.name ?? ''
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

const isArtType = entityType === 'adversary' || entityType === 'npc' || entityType === 'scene' || entityType === 'pc'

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
  if (!isArtType) return null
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
  if (entityType === 'pc') return data.level ? `Level ${data.level}` : ''
  if (entityType === 'adversary') return data.role ? String(data.role) : ''
  return data.combatRole ? `NPC · ${data.combatRole}` : ''
}

function artMeta(data: Record<string, unknown>): string {
  if (entityType === 'pc') return [data.class, data.subclass, data.ancestry, data.community].filter(Boolean).join(' · ')
  if (entityType === 'scene') return data.status ? capitalize(String(data.status)) : ''
  const parts = entityType === 'adversary'
    ? [data.tier !== undefined && `Tier ${data.tier}`, data.difficulty !== undefined && `Difficulty ${data.difficulty}`, data.maxHp !== undefined && `${data.maxHp} HP`]
    : [data.location ? stripWikilinks(String(data.location)) : '', data.disposition]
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
    <header class="list-header">
      <div v-if="backdrop.length" class="list-backdrop" aria-hidden="true">
        <div v-for="u in backdrop" :key="u" class="list-backdrop-img" :style="{ backgroundImage: `url(&quot;${u}&quot;)` }" />
      </div>
      <div class="list-header-main">
        <div class="list-eyebrow">World<template v-if="campaignName"> · {{ campaignName }}</template></div>
        <div class="list-title-row">
          <div class="list-title-block">
            <h1 class="list-title" :style="{ color: entityColor.color }">{{ typeLabels[entityType] ?? entityType }}</h1>
            <span class="list-count">{{ heading }}</span>
          </div>
          <NuxtLink :to="`/world/${entityType}/new`" class="btn-new-outline">
            <Plus :size="14" /> New {{ singularLabels[entityType] ?? entityType }}
          </NuxtLink>
        </div>
        <div class="list-controls">
          <div class="search-field search-field-wide">
            <Search :size="14" class="search-icon" />
            <input
              v-model="searchQuery"
              type="text"
              class="search-input"
              :placeholder="entityType === 'npc' ? 'Search name, place, trait…' : 'Search name or description…'"
            />
          </div>
          <div v-if="pills.length || nextSlugs" class="list-pills">
            <button v-for="p in pills" :key="p.id" type="button" class="list-pill" :class="{ active: pill === p.id }" @click="pill = p.id">{{ p.label }}</button>
            <button
              v-if="nextSlugs" type="button" class="list-pill" :class="{ active: nextOnly }"
              :aria-pressed="nextOnly" :title="`In ${nextSession?.label}`" :aria-label="`Next session: ${nextSession?.label}`"
              @click="nextOnly = !nextOnly"
            ><CalendarClock :size="12" /> Next session</button>
          </div>
          <div v-if="statuses.length" class="list-pills" role="group" aria-label="Status">
            <button type="button" class="list-pill" :class="{ active: !activeStatus }" @click="statusFilter = ''">Any</button>
            <button v-for="st in statuses" :key="st" type="button" class="list-pill" :class="{ active: activeStatus === st }" @click="statusFilter = st">{{ capitalize(st) }}</button>
          </div>
          <label v-if="tags.length" class="list-group">
            Tag:
            <select v-model="tagFilter" class="list-group-select">
              <option value="">Any</option>
              <option v-for="t in tags" :key="t.tag" :value="t.tag">{{ t.tag }} ({{ t.count }})</option>
            </select>
          </label>
          <label v-if="entityType === 'npc'" class="list-group">
            Group:
            <select v-model="groupMode" class="list-group-select">
              <option value="location">Location</option>
              <option value="none">None</option>
            </select>
          </label>
        </div>
      </div>
    </header>
    <div v-if="filteredEntities.length" ref="rosterEl" class="entity-roster">
      <section v-for="sec in sections" :key="sec.label" class="roster-section">
      <h2 v-if="sec.label" class="section-heading">{{ sec.label }} <span class="section-count">{{ sec.items.length }}</span></h2>
      <NuxtLink
        v-for="e in sec.items"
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
      </section>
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

.entity-roster { display: flex; flex-direction: column; }
.roster-section { display: flex; flex-direction: column; }
.section-heading {
  font-family: var(--font-display); font-size: 18px; font-weight: 400; color: var(--accent);
  margin: 22px 0 0; padding: 0 8px 6px; border-bottom: 1px solid rgba(208, 152, 92, 0.2);
}
.section-count { font-family: inherit; font-size: 12px; color: var(--text-muted); margin-left: 6px; }

.list-header { position: relative; margin: -28px -32px 16px; padding: 28px 32px 0; }
.list-backdrop {
  position: absolute; inset: 0; display: flex; opacity: 0.35; pointer-events: none;
  -webkit-mask-image: linear-gradient(to bottom, #000a, transparent 90%);
  mask-image: linear-gradient(to bottom, #000a, transparent 90%);
}
.list-backdrop-img { flex: 1; background-size: cover; background-position: center; }
.list-header-main { position: relative; }
.list-eyebrow { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--accent); }
.list-title-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-top: 6px; flex-wrap: wrap; }
.list-title-block { display: flex; align-items: baseline; gap: 16px; flex-wrap: wrap; min-width: 0; }
.list-title { font-family: var(--font-display); font-size: 38px; font-weight: 400; margin: 0; line-height: 1.1; }
.list-count { font-size: 13px; color: var(--text-secondary); }
.btn-new-outline {
  display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; font-size: 13px;
  color: var(--accent); border: 1px solid rgba(208, 152, 92, 0.4); border-radius: 999px;
  text-decoration: none; background: none; white-space: nowrap;
  transition: background var(--transition-fast);
}
.btn-new-outline:hover { background: var(--accent-bg); text-decoration: none; }
.list-controls { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; margin-top: 20px; }
.search-field-wide { flex: 1 1 280px; width: auto; }
.search-field-wide .search-input { border-bottom-color: var(--border); }
.search-field-wide .search-input:focus { border-bottom-color: var(--accent); }
.list-pills { display: flex; gap: 8px; flex-wrap: wrap; }
.list-pill {
  padding: 3px 12px; font-size: 12px; background: none; cursor: pointer;
  color: var(--text-secondary); border: 1px solid var(--border); border-radius: 999px;
}
.list-pill { display: inline-flex; align-items: center; gap: 5px; }
.list-pill:hover { color: var(--text-primary); }
.list-pill.active { color: var(--accent); border-color: var(--accent); }
.list-group { font-size: 12px; color: var(--text-secondary); display: inline-flex; align-items: center; gap: 6px; }
.list-group-select { background: none; border: none; color: var(--accent); font-size: 12px; cursor: pointer; }
@media (max-width: 600px) {
  .list-header { margin: -28px -16px 16px; padding: 28px 16px 0; }
  .list-title { font-size: 30px; }
}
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

.empty-state {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 32px; border: 1px dashed var(--border); border-radius: var(--radius-lg);
  color: var(--text-muted); font-size: 13px; cursor: pointer;
  transition: border-color var(--transition-fast), color var(--transition-fast);
}
.empty-state:hover { border-color: var(--accent); color: var(--accent); }
</style>
