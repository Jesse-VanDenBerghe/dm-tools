<script setup lang="ts">
import { ExternalLink, ArrowRight, X } from '@lucide/vue'
import { ENCOUNTER_STAT_FIELDS, NPC_STAT_FIELDS, isEncounterEntityType, npcStatBlock } from '~/utils/encounter'

const TYPE_LABELS: Record<string, string> = {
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

const SUBTITLE_FIELDS: Record<string, string[]> = {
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

const { state, close } = useSlideOver()
const entity = ref<{ data: Record<string, unknown>; body: string; obsidianUri?: string } | null>(null)
const api = useApi()
const route = useRoute()
const encounterType = computed(() => isEncounterEntityType(state.value.entityType) ? state.value.entityType : null)
const npcStats = computed(() => state.value.entityType === 'npc' && entity.value ? npcStatBlock({ ...entity.value.data, slug: state.value.entitySlug }) : null)
const sceneEditable = computed(() => /^\/sessions\/\d+\/prep\/?$/.test(route.path) || route.path.startsWith('/world/'))

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && state.value.isOpen && !event.defaultPrevented) {
    close()
  }
}

onMounted(() => document.addEventListener('keydown', handleKeydown))
onUnmounted(() => document.removeEventListener('keydown', handleKeydown))

watch(() => [state.value.entityType, state.value.entitySlug], async ([type, slug]) => {
  if (type && slug) {
    entity.value = null
    entity.value = await api.get(`/api/vault/${type}/${slug}`)
  } else {
    entity.value = null
  }
})

const { groupedEntities, entityLinkColor, openEntity } = useWikilinks(entity)

const detailPath = computed(() => {
  if (!state.value.entityType || !state.value.entitySlug) return null
  return `/world/${state.value.entityType}/${state.value.entitySlug}`
})

const entityColor = useEntityColor(computed(() => state.value.entityType ?? ''))
const entityKey = computed(() => `${state.value.entityType}-${state.value.entitySlug}`)


const subtitle = computed(() => {
  if (!entity.value || !state.value.entityType) return ''
  const fields = SUBTITLE_FIELDS[state.value.entityType] ?? []
  const parts = fields.map(f => entity.value!.data[f]).filter(Boolean).map(v =>
    state.value.entityType === 'scene' ? String(v).charAt(0).toUpperCase() + String(v).slice(1) : String(v)
  )
  return parts.join(' · ')
})

const pcStatFields = new Set([
  'level', 'evasion', 'armor_score', 'armor_slots',
  'max_hp', 'max_stress', 'threshold_major', 'threshold_severe',
  'max_hope', 'current_hope', 'hope', 'proficiency',
  'agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge',
])
const hiddenFieldSet = computed(() => {
  const subs = SUBTITLE_FIELDS[state.value.entityType ?? ''] ?? []
  const extra = state.value.entityType === 'pc' ? pcStatFields : encounterType.value ? ENCOUNTER_STAT_FIELDS : state.value.entityType === 'npc' && npcStats.value ? NPC_STAT_FIELDS : new Set<string>()
  return new Set(['name', 'slug', 'status', 'tags', 'image', 'experiences', 'adversaries', 'environments', ...subs, ...extra])
})

function hasWikilink(value: unknown): boolean {
  const str = String(Array.isArray(value) ? value.join(', ') : value ?? '')
  return /\[\[/.test(str)
}

const metadataFields = computed(() => {
  if (!entity.value) return []
  return Object.entries(entity.value.data)
    .filter(([key]) => !hiddenFieldSet.value.has(key))
    .filter(([, value]) => value != null && value !== '')
    .filter(([, value]) => !hasWikilink(value))
    .map(([key, value]) => ({
      key,
      value: String(Array.isArray(value) ? value.join(', ') : value),
    }))
})

const pcExperiences = computed(() => {
  if (!entity.value || state.value.entityType !== 'pc') return []
  const value = entity.value.data.experiences
  if (Array.isArray(value)) return value.map(String)
  if (typeof value === 'string') return value.split(/[,;\n]/).map(v => v.trim()).filter(Boolean)
  return []
})
</script>

<template>
  <Transition name="slide">
    <div v-if="state.isOpen" class="slideover">
      <div class="slideover-inner">
        <!-- Close / actions bar -->
        <div class="slideover-toolbar">
          <div class="toolbar-actions">
            <a v-if="entity?.obsidianUri" :href="entity.obsidianUri" class="btn-action" title="Open in Obsidian"><ExternalLink :size="13" /></a>
            <NuxtLink v-if="detailPath" :to="detailPath" class="btn-action" title="Full detail page" @click="close"><ArrowRight :size="13" /></NuxtLink>
          </div>
          <button class="slideover-close" @click="close"><X :size="14" /></button>
        </div>

        <div v-if="entity" :key="entityKey" class="slideover-body">
          <!-- Mini hero -->
          <div class="hero">
            <div class="hero-type" :style="{ color: entityColor.color }">{{ TYPE_LABELS[state.entityType ?? ''] ?? state.entityType }}</div>
            <h2 class="hero-name">{{ entity.data.name }}</h2>
            <div v-if="subtitle" class="hero-subtitle">{{ subtitle }}</div>
            <div v-if="entity.data.status" class="hero-status" :class="`status-${entity.data.status}`">&#9679; {{ entity.data.status }}</div>
            <div v-if="entity.data.tags && (entity.data.tags as string[]).length" class="hero-tags">{{ (entity.data.tags as string[]).join(' · ') }}</div>
            <div class="hero-divider" />
          </div>

          <!-- PC stat block -->
          <PcStatBlock
            v-if="state.entityType === 'pc'"
            :entity-type="state.entityType"
            :slug="state.entitySlug!"
            :data="entity.data"
            :body="entity.body"
            compact
            @updated="d => { if (entity) entity.data = d }"
          />
          <EncounterStatBlock v-if="encounterType" :entity-type="encounterType" :data="entity.data" compact />
          <EncounterStatBlock v-if="npcStats" entity-type="adversary" :data="npcStats" compact />
          <SceneEncounterPanel v-if="state.entityType === 'scene' && state.entitySlug" :scene-slug="state.entitySlug" :scene-data="entity.data" :editable="sceneEditable" @updated="data => { if (entity) entity.data = data }" />

          <div v-if="pcExperiences.length" class="pc-experiences">
            <span class="experience-label">Experiences</span>
            <span v-for="experience in pcExperiences" :key="experience" class="experience-chip">{{ experience }}</span>
          </div>

          <!-- Linked entities -->
          <div v-if="groupedEntities.length" class="linked-entities">
            <div v-for="group in groupedEntities" :key="group.type" class="entity-group">
              <component :is="group.icon" :size="11" class="entity-group-icon" />
              <span v-for="(name, i) in group.entities" :key="name">
                <span v-if="i > 0" class="entity-sep">, </span>
                <span class="linked-entity" :style="{ color: entityLinkColor(name) }" @click="openEntity(name)">{{ name }}</span>
              </span>
            </div>
          </div>

          <!-- Metadata -->
          <div v-if="metadataFields.length" class="metadata">
            <div v-for="field in metadataFields" :key="field.key" class="meta-item">
              <span class="meta-label">{{ field.key }}</span>
              <span class="meta-value">{{ field.value }}</span>
            </div>
          </div>

          <!-- Body divider -->
          <div class="body-divider" />

          <!-- Body content -->
          <div v-if="entity.body" class="body-content">
            <WikilinkBody :text="entity.body" />
          </div>

          <!-- Attachments -->
          <div v-if="entity.data.image" class="attachments">
            <div class="section-label">Attachments</div>
            <a :href="`/api/vault/${state.entityType}/${state.entitySlug}/image/${entity.data.image}`" target="_blank" class="attachment-item">
              <img :src="`/api/vault/${state.entityType}/${state.entitySlug}/image/${entity.data.image}`" :alt="String(entity.data.image)" />
              <span class="attachment-name">{{ entity.data.image }}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.slideover {
  background: var(--bg-primary);
  border-left: none;
  box-shadow: -4px 0 16px rgba(0, 0, 0, 0.3);
  display: flex; flex-direction: column;
  height: 100vh;
  overflow: hidden;
  position: relative;
}
.slideover::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  width: 1px;
  background: linear-gradient(180deg, rgba(208, 152, 92, 0.35), rgba(208, 152, 92, 0.08) 70%, transparent);
  pointer-events: none;
  z-index: 1;
}
.slideover-inner {
  min-width: 0; width: 100%;
  flex: 1; overflow-y: auto;
  display: flex; flex-direction: column;
}
.slide-enter-active, .slide-leave-active { transition: flex var(--transition-base) ease-out, opacity var(--transition-base) ease-out, min-width var(--transition-base) ease-out; }
.slide-enter-from, .slide-leave-to { flex: 0; min-width: 0; opacity: 0; }

/* Toolbar */
.slideover-toolbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 10px 16px; flex-shrink: 0;
}
.toolbar-actions { display: flex; gap: 6px; }
.btn-action {
  color: var(--text-muted); text-decoration: none;
  padding: 4px; display: inline-flex; align-items: center;
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast);
}
.btn-action:hover { color: var(--accent); text-decoration: none; }
.slideover-close {
  background: none; border: none; color: var(--text-muted); padding: 4px;
  cursor: pointer; display: inline-flex; align-items: center;
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast), background var(--transition-fast);
}
.slideover-close:hover { color: var(--text-primary); background: var(--bg-tertiary); }

/* Body */
.slideover-body { padding: 0 20px 24px; overflow-wrap: break-word; }

/* Mini hero */
.hero {
  text-align: center;
  padding: 0 0 16px;
  position: relative;
  margin-bottom: 16px;
}
.hero-type {
  font-family: var(--font-display);
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 3px; margin-bottom: 6px;
}
.hero-name {
  font-family: var(--font-display);
  font-size: 22px; font-weight: 400;
  color: var(--text-primary);
  letter-spacing: 0.5px;
  margin: 0 0 4px;
}
.hero-subtitle {
  font-size: 12px; color: var(--accent);
  letter-spacing: 0.3px;
}
.hero-status {
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 1.5px; margin-top: 6px;
}
.status-alive, .status-active { color: var(--green); }
.status-dead, .status-disbanded, .status-ruined { color: var(--red); }
.status-missing, .status-unknown, .status-hidden { color: var(--purple); }
.status-contested, .status-secret, .status-rising { color: var(--blue); }
.hero-tags {
  font-size: 9px; color: var(--text-muted);
  letter-spacing: 0.5px; margin-top: 6px;
}
.hero-divider {
  position: absolute; bottom: 0;
  left: 10%; right: 10%;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.45), transparent);
}

/* Linked entities */
.linked-entities {
  display: flex; justify-content: center; flex-wrap: wrap;
  gap: 3px 12px; margin-bottom: 14px;
  font-size: 11px;
}
.pc-experiences {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin: -4px 0 14px;
}
.experience-label { color: var(--accent); font-size: 8px; text-transform: uppercase; letter-spacing: 1px; margin-right: 3px; }
.experience-chip { color: var(--text-secondary); font-size: 10px; padding: 2px 7px; border: 1px solid var(--border); border-radius: 999px; }
.entity-group {
  display: inline-flex; align-items: center; gap: 4px;
}
.entity-group-icon {
  color: var(--text-muted); opacity: 0.6; flex-shrink: 0;
}
.linked-entity {
  cursor: pointer; transition: opacity var(--transition-fast);
  letter-spacing: 0.3px;
}
.linked-entity:hover { opacity: 0.7; }
.entity-sep { color: var(--text-muted); opacity: 0.3; }

/* Metadata */
.metadata {
  display: flex; justify-content: center; flex-wrap: wrap;
  gap: 6px 24px; margin-bottom: 14px;
  font-size: 10px;
}
.meta-item { text-align: center; }
.meta-label {
  display: block;
  font-family: var(--font-display);
  font-size: 8px; text-transform: uppercase;
  letter-spacing: 1px; color: var(--accent);
  margin-bottom: 2px;
}
.meta-value { color: var(--text-secondary); font-size: 11px; }

/* Body divider */
.body-divider {
  height: 1px; margin-bottom: 16px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.25), transparent 70%);
}

/* Body content */
.body-content {
  font-size: 13px; line-height: 1.7;
  color: var(--text-secondary);
}
.body-content :deep(.wikilink-body) {
  font-size: 13px; line-height: 1.7;
}
.body-content :deep(.wikilink-body p) {
  margin: 0 0 10px;
}
.body-content :deep(.wikilink-body h2) {
  font-family: var(--font-display);
  font-size: 15px; font-weight: 400;
  color: var(--accent);
  margin: 22px 0 8px;
  padding-bottom: 6px;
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
  font-size: 13px; font-weight: 400;
  color: var(--accent); opacity: 0.8;
  margin: 18px 0 6px;
}
.body-content :deep(.wikilink-body h4) {
  font-size: 12px; font-weight: 600;
  color: var(--text-primary);
  margin: 14px 0 4px;
}
.body-content :deep(.wikilink-body blockquote) {
  border-left: 2px solid rgba(208, 152, 92, 0.3);
  margin: 10px 0; padding: 3px 12px;
  color: var(--text-secondary); font-style: italic;
}
.body-content :deep(.wikilink-body strong) { color: var(--text-primary); }
.body-content :deep(.wikilink-body ul),
.body-content :deep(.wikilink-body ol) {
  margin: 4px 0 10px; padding-left: 18px;
}
.body-content :deep(.wikilink-body li) { margin-bottom: 3px; }

/* Attachments */
.attachments { margin-top: 20px; }
.section-label {
  font-family: var(--font-display);
  font-size: 15px; font-weight: 400;
  color: var(--accent);
  margin-bottom: 8px;
  padding-bottom: 6px;
  position: relative;
}
.section-label::after {
  content: '';
  position: absolute; bottom: 0; left: 0; right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 50%);
}
.attachment-item {
  display: inline-block; text-decoration: none; color: var(--text-secondary);
}
.attachment-item img {
  max-width: 100%; max-height: 180px; border-radius: 6px;
  border: 1px solid var(--border); display: block;
  transition: border-color var(--transition-fast);
}
.attachment-item img:hover { border-color: var(--accent); }
.attachment-name {
  font-size: 11px; color: var(--text-muted); margin-top: 4px; display: block;
}
</style>
