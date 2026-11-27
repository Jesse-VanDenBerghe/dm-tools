<script setup lang="ts">
import { Archive, ArchiveRestore, CalendarClock, Plus, Search } from '@lucide/vue'
import { isEncounterEntityType, npcStatBlock } from '~/utils/encounter'
import { SCENE_TYPE_COLORS } from '~/types/entities'
import type { TokenCrop } from '~/server/utils/db'
import { stripBackground } from '~/utils/tokenCrop'
import { applyPill, distinctStatuses, groupByLocation, tagCounts, type ListPill } from '~/utils/entityList'
import { ENTITY_TYPE_ICONS } from '~/types/entities'

const route = useRoute()
const api = useApi()
const entityType = route.params.type as string
const typeIcon = ENTITY_TYPE_ICONS[entityType]
const entityColor = useEntityColor(entityType)

const { images: tokens } = useTokenImages(artOwnerType(entityType) ?? 'adversary_token')
// the stat block list (adversary type) also shows NPCs that carry a stat block; they keep their own pages
const withNpcs = entityType === 'adversary'
const { images: npcTokens } = useTokenImages('npc_token')
type Entity = { data: Record<string, unknown>; body?: string; slug: string; image?: string | null; type?: string }
const { data: entities } = await useAsyncData(`entities-${entityType}`, async () => {
  const own = await api.get<Entity[]>(`/api/vault/entities?type=${entityType}`)
  if (!withNpcs) return own
  const npcs = (await api.get<Entity[]>('/api/vault/entities?type=npc')).filter(e => npcStatBlock({ ...e.data, slug: e.slug }))
  return [...own, ...npcs.map(e => ({ ...e, type: 'npc' }))]
    .sort((a, b) => String(a.data.name ?? a.slug).localeCompare(String(b.data.name ?? b.slug)))
})
const rowType = (e: { type?: string }) => e.type ?? entityType

const typeLabels: Record<string, string> = {
  npc: 'NPCs',
  location: 'Locations',
  faction: 'Factions',
  item: 'Items',
  lore: 'Lore',
  scene: 'Scenes',
  pc: 'PCs',
  adversary: 'Stat blocks',
  environment: 'Environments',
  gmnote: 'GM notes',
}

const singularLabels: Record<string, string> = {
  npc: 'NPC',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  scene: 'Scene',
  pc: 'PC',
  adversary: 'Stat block',
  environment: 'Environment',
  gmnote: 'GM note',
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
// NPCs group by where they are, locations by their parent location
const groupable = entityType === 'npc' || entityType === 'location'
const groupKey = `dm-list-group-${entityType}`
onMounted(() => {
  try {
    const p = localStorage.getItem(pillKey)
    if (p === 'all' || p === 'noart' || (p === 'fight' && entityType === 'npc')) pill.value = p
    if (groupable && localStorage.getItem(groupKey) === 'location') groupMode.value = 'location'
  } catch { /* storage unavailable */ }
})
watch(pill, v => { try { localStorage.setItem(pillKey, v) } catch { /* storage unavailable */ } })
watch(groupMode, v => { try { localStorage.setItem(groupKey, v) } catch { /* storage unavailable */ } })

// only types with art get pills; "All" alone would be noise
const tagFilter = ref('')
const statusFilter = ref('')
const nextOnly = ref(false)
const filtersKey = `dm-list-filters-${entityType}`
const ARCHIVED = 'archived'
// played scenes leave the list and the prep board; unarchiving puts them back as available
const archiveError = ref('')
async function toggleArchive(e: Entity) {
  const status = e.data.status === ARCHIVED ? 'available' : ARCHIVED
  archiveError.value = ''
  try {
    await api.put(`/api/vault/scene/${e.slug}`, { data: { status } })
    // useAsyncData data is shallow: replace the row so the list re-renders
    entities.value = entities.value?.map(x => x === e ? { ...x, data: { ...x.data, status } } : x) ?? null
  } catch (cause) {
    archiveError.value = `Could not ${status === ARCHIVED ? 'archive' : 'unarchive'} ${e.data.name ?? e.slug}: ${cause instanceof Error ? cause.message : 'save failed'}`
  }
}
type NextEntities = { label: string; scenes: string[]; adversaries: string[]; environments: string[]; npcs: string[] }
const nextSession = ref<NextEntities | null>(null)
const nextSlugs = computed(() => {
  const n = nextSession.value
  const byType = n && ({ scene: n.scenes, adversary: n.adversaries, environment: n.environments, npc: n.npcs } as Record<string, string[]>)
  const list = byType?.[entityType]
  // keys are type:slug so an NPC and an adversary sharing a slug don't collide
  return list ? new Set([...list.map(s => `${entityType}:${s}`), ...(withNpcs ? (byType!.npc ?? []).map(s => `npc:${s}`) : [])]) : null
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
// "archived" always gets its pill: it is the only way back to entries hidden by default
const statuses = computed(() => { const s = distinctStatuses(entities.value ?? []); return s.length > 1 || s.includes(ARCHIVED) ? s : [] })
// a stored value that no longer exists counts as Any
const activeTag = computed(() => tags.value.some(t => t.tag === tagFilter.value) ? tagFilter.value : '')
const activeStatus = computed(() => statuses.value.includes(statusFilter.value) ? statusFilter.value : '')
// a pill that disappears (last scene unarchived) drops its filter, so it does not come back on its own later
watch(statuses, s => { if (statusFilter.value && !s.includes(statusFilter.value)) statusFilter.value = '' })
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
    && (activeStatus.value ? String(e.data.status) === activeStatus.value : e.data.status !== ARCHIVED)
    && (!nextActive.value || nextSlugs.value!.has(`${rowType(e)}:${e.slug}`)),
  )
})

function npcLocation(data: Record<string, unknown>): string {
  return data.location ? stripWikilinks(String(data.location)) : ''
}

const entryName = (e: Entity) => String(e.data.name ?? e.slug)
const parentOf = (e: Entity) => e.data.parent ? stripWikilinks(String(e.data.parent)).trim() : ''

const sections = computed(() => {
  if (!groupable || groupMode.value !== 'location') return [{ label: '', items: filteredEntities.value }]
  if (entityType === 'npc') return groupByLocation(filteredEntities.value, e => npcLocation(e.data))
  // a location that others sit in heads its own group instead of landing under "No parent"
  const parents = new Set((entities.value ?? []).map(parentOf).filter(Boolean))
  return groupByLocation(filteredEntities.value, e => parentOf(e) || (parents.has(entryName(e)) ? entryName(e) : ''), 'No parent')
    .map(sec => ({ ...sec, items: [...sec.items].sort((a, b) => Number(entryName(b) === sec.label) - Number(entryName(a) === sec.label)) }))
})

const heading = computed(() => {
  const all = entities.value ?? []
  const withArt = all.filter(e => artImage(e)?.url).length
  const archived = all.filter(e => e.data.status === ARCHIVED).length
  const count = `${all.length - archived} ${entityType === 'pc' ? 'characters' : typeLabels[entityType]?.toLowerCase() ?? 'entries'}`
  const parts = entityType === 'npc'
    ? [`${all.length} people`, `${all.filter(e => e.data.combatRole).length} can fight`, `${withArt} with art`]
    : withNpcs ? [count, `${all.filter(e => e.type === 'npc').length} NPCs`, `${withArt} with art`]
    : isArtType ? [count, `${withArt} with art`] : [count]
  if (archived) parts.push(`${archived} archived`)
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

const isArtType = entityType === 'scene' || !!artOwnerType(entityType)

const rosterEl = ref<HTMLElement | null>(null)
const strip = ref({ w: 0, h: 0 })
let ro: ResizeObserver | undefined
function measureStrip() {
  const el = rosterEl.value?.querySelector<HTMLElement>('.ui-art-strip')
  if (el) strip.value = { w: el.clientWidth, h: el.clientHeight }
}
onMounted(() => {
  ro = new ResizeObserver(measureStrip)
  if (rosterEl.value) ro.observe(rosterEl.value)
  measureStrip()
})
onBeforeUnmount(() => ro?.disconnect())

type Row = { slug: string; image?: string | null; type?: string }
// scenes carry a plain image and no token crop; the others use the token image
function artImage(e: Row): { url: string; crop: TokenCrop | null } | null {
  if (!isArtType) return null
  if (entityType === 'scene') return e.image ? { url: e.image, crop: null } : null
  return (rowType(e) === 'npc' && withNpcs ? npcTokens : tokens).value[e.slug] ?? null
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

// chip and meta frontmatter fields for the types that have no bespoke row logic
const CHIP_FIELD: Record<string, string> = { location: 'type', faction: 'type', item: 'rarity', lore: 'category', environment: 'environmentType' }
const META_FIELDS: Record<string, string[]> = { location: ['parent'], faction: ['status'], item: ['type', 'owner'], lore: ['type'] }

// a value that just repeats the entity type (e.g. type: location) says nothing
function shown(v: unknown): string {
  const t = v ? stripWikilinks(String(v)) : ''
  return t.toLowerCase() === entityType ? '' : t
}

function artChip(data: Record<string, unknown>): string {
  if (entityType === 'scene') return data.sceneType ? capitalize(String(data.sceneType)) : ''
  if (entityType === 'pc') return data.level ? `Level ${data.level}` : ''
  if (entityType === 'adversary') return data.role ? String(data.role) : ''
  const chipField = CHIP_FIELD[entityType]
  if (chipField) return shown(data[chipField])
  return data.combatRole ? `NPC · ${data.combatRole}` : ''
}

function artMeta(data: Record<string, unknown>): string {
  if (entityType === 'pc') return [data.class, data.subclass, data.ancestry, data.community].filter(Boolean).join(' · ')
  if (entityType === 'scene') return data.status ? capitalize(String(data.status)) : ''
  const metaFields = META_FIELDS[entityType]
  if (metaFields) return metaFields.map(f => shown(data[f])).filter(Boolean).join(' · ')
  if (entityType === 'environment') return [data.tier !== undefined && `Tier ${data.tier}`, data.difficulty !== undefined && `Difficulty ${data.difficulty}`].filter(Boolean).join(' · ')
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
  <div class="ui-page entity-list-page">
    <PageHero
      :eyebrow="campaignName ? `World · ${campaignName}` : 'World'"
      :title="typeLabels[entityType] ?? entityType"
      :title-color="entityColor.color"
      :stats="heading"
      :backdrop="backdrop"
    >
      <template #action>
        <NuxtLink :to="`/world/${entityType}/new`" class="ui-btn-outline">
          <Plus :size="14" /> New {{ singularLabels[entityType] ?? entityType }}
        </NuxtLink>
      </template>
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
        <div v-if="pills.length || nextSlugs" class="ui-pills">
          <button v-for="p in pills" :key="p.id" type="button" class="ui-pill" :class="{ active: pill === p.id }" @click="pill = p.id">{{ p.label }}</button>
          <button
            v-if="nextSlugs" type="button" class="ui-pill" :class="{ active: nextOnly }"
            :aria-pressed="nextOnly" :title="`In ${nextSession?.label}`" :aria-label="`Next session: ${nextSession?.label}`"
            @click="nextOnly = !nextOnly"
          ><CalendarClock :size="12" /> Next session</button>
        </div>
        <div v-if="statuses.length" class="ui-pills" role="group" aria-label="Status">
          <button type="button" class="ui-pill" :class="{ active: !activeStatus }" @click="statusFilter = ''">Any</button>
          <button v-for="st in statuses" :key="st" type="button" class="ui-pill" :class="{ active: activeStatus === st }" @click="statusFilter = st">{{ capitalize(st) }}</button>
        </div>
        <label v-if="tags.length" class="list-group">
          Tag:
          <select v-model="tagFilter" class="list-group-select">
            <option value="">Any</option>
            <option v-for="t in tags" :key="t.tag" :value="t.tag">{{ t.tag }} ({{ t.count }})</option>
          </select>
        </label>
        <label v-if="groupable" class="list-group">
          Group:
          <select v-model="groupMode" class="list-group-select">
            <option value="location">{{ entityType === 'location' ? 'Parent' : 'Location' }}</option>
            <option value="none">None</option>
          </select>
        </label>
      </div>
    </PageHero>
    <p v-if="archiveError" class="ui-error" role="alert">{{ archiveError }}</p>
    <div v-if="filteredEntities.length" ref="rosterEl" class="entity-roster">
      <section v-for="sec in sections" :key="sec.label" class="roster-section">
      <h2 v-if="sec.label" class="ui-section-heading roster-heading">{{ sec.label }} <span class="section-count">{{ sec.items.length }}</span></h2>
      <div v-for="e in sec.items" :key="`${rowType(e)}:${e.slug}`" class="roster-row">
      <NuxtLink
        :to="`/world/${rowType(e)}/${e.slug}`"
        class="ui-art-row roster-entry"
        :class="{ 'no-art': !isArtType }"
      >
          <div v-if="isArtType" class="ui-art-strip" :class="{ 'no-art': !artImage(e)?.url }" :style="artStyle(e)">
            <span v-if="!artImage(e)?.url && typeIcon" class="ui-art-initials ui-art-icon"><component :is="typeIcon" /></span>
          </div>
          <div class="ui-art-text">
            <div class="ui-art-top">
              <span class="ui-art-name">{{ e.data.name }}</span>
              <span v-if="rowType(e) === 'npc' && withNpcs" class="ui-chip ui-chip-accent">NPC{{ e.data.combatRole ? ` · ${e.data.combatRole}` : '' }}</span>
              <span v-else-if="artChip(e.data)" class="ui-chip" :class="{ 'ui-chip-accent': entityType === 'npc' }" :style="chipStyle(e.data)">{{ artChip(e.data) }}</span>
            </div>
            <div v-if="artMeta(e.data)" class="ui-art-meta">{{ artMeta(e.data) }}</div>
            <div v-if="getExcerpt(e.body)" class="art-excerpt">{{ getExcerpt(e.body) }}</div>
          </div>
      </NuxtLink>
      <button
        v-if="entityType === 'scene'" type="button" class="ui-text-btn roster-archive"
        :aria-label="`${e.data.status === ARCHIVED ? 'Unarchive' : 'Archive'} ${e.data.name ?? e.slug}`"
        @click="toggleArchive(e)"
      ><component :is="e.data.status === ARCHIVED ? ArchiveRestore : Archive" :size="14" /> {{ e.data.status === ARCHIVED ? 'Unarchive' : 'Archive' }}</button>
      </div>
      </section>
    </div>
    <p v-else-if="searchQuery.trim() || entities?.length" class="empty-state">No {{ typeLabels[entityType]?.toLowerCase() ?? 'entities' }} match {{ searchQuery.trim() ? 'your search' : 'these filters' }}.</p>
    <div v-else class="empty-state" @click="navigateTo(`/world/${entityType}/new`)">
      <Plus :size="14" />
      <span>Create your first {{ singularLabels[entityType]?.toLowerCase() ?? 'entity' }}</span>
    </div>
  </div>
</template>

<style scoped>
/* list-page-only pieces; shared looks live in assets/css/ui.css, the header in PageHero */
.entity-list-page { padding-bottom: 28px; }

.entity-roster { display: flex; flex-direction: column; }
.roster-section { display: flex; flex-direction: column; }
.roster-row { position: relative; }
/* shown on hover or keyboard focus, so the rows stay clean */
.roster-archive { position: absolute; right: 12px; top: 12px; z-index: 2; display: inline-flex; align-items: center; gap: 5px; opacity: 0; transition: opacity var(--transition-fast); }
.roster-row:hover .roster-archive, .roster-archive:focus-visible { opacity: 1; }
.roster-heading { justify-content: flex-start; margin-bottom: 0; padding-left: 8px; }
.section-count { font-family: inherit; font-size: 12px; color: var(--text-muted); margin-left: 6px; }

.list-controls { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; margin-top: 20px; }
.list-group { font-size: 12px; color: var(--text-secondary); display: inline-flex; align-items: center; gap: 6px; }
.list-group-select { background: none; border: none; color: var(--accent); font-size: 12px; cursor: pointer; }

.art-excerpt { font-size: 12px; color: var(--text-secondary); display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }

.search-field { position: relative; width: 280px; }
.search-field-wide { flex: 1 1 280px; width: auto; }
.search-icon {
  position: absolute; left: 0; top: 50%; transform: translateY(-50%);
  color: var(--accent); opacity: 0.4; pointer-events: none; transition: opacity var(--transition-fast);
}
.search-field:focus-within .search-icon { opacity: 0.8; }
.search-input {
  width: 100%; padding: 6px 8px 6px 22px; background: none; border: none;
  border-bottom: 1px solid var(--border); border-radius: 0; color: var(--text-primary); font-size: 13px;
  transition: border-color var(--transition-fast);
}
.search-input:focus { outline: none; border-color: transparent; border-bottom-color: var(--accent); box-shadow: none; }
.search-input::placeholder { color: var(--text-muted); }

.empty-state {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 32px; border: 1px dashed var(--border); border-radius: var(--radius-lg);
  color: var(--text-muted); font-size: 13px; cursor: pointer;
  transition: border-color var(--transition-fast), color var(--transition-fast);
}
.empty-state:hover { border-color: var(--accent); color: var(--accent); }
</style>
