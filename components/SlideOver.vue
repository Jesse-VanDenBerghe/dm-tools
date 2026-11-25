<script setup lang="ts">
import { ExternalLink, ArrowRight, X } from '@lucide/vue'
import { isEncounterEntityType, npcStatBlock } from '~/utils/encounter'
import { entityFacts } from '~/utils/entityFacts'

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

const detailPath = computed(() => {
  if (!state.value.entityType || !state.value.entitySlug) return null
  return `/world/${state.value.entityType}/${state.value.entitySlug}`
})

const entityKey = computed(() => `${state.value.entityType}-${state.value.entitySlug}`)


const facts = computed(() => entity.value && state.value.entityType ? entityFacts(state.value.entityType, entity.value.data) : [])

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
          <EntityBanner :entity-type="state.entityType!" :slug="state.entitySlug!" :data="entity.data" compact />
          <dl v-if="facts.length" class="facts">
            <div v-for="fact in facts" :key="fact.label" class="fact"><dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div>
          </dl>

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
          <EncounterStatBlock v-if="encounterType" class="flat-stats" :entity-type="encounterType" :data="entity.data" compact />
          <EncounterStatBlock v-if="npcStats" class="flat-stats" entity-type="adversary" :data="npcStats" compact />
          <SceneEncounterPanel v-if="state.entityType === 'scene' && state.entitySlug" :scene-slug="state.entitySlug" :scene-data="entity.data" :editable="sceneEditable" @updated="data => { if (entity) entity.data = data }" />

          <div v-if="pcExperiences.length" class="pc-experiences">
            <span class="experience-label">Experiences</span>
            <span v-for="experience in pcExperiences" :key="experience" class="experience-chip">{{ experience }}</span>
          </div>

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
  padding: 10px 16px; position: absolute; top: 0; left: 0; right: 0; z-index: 2;
}
.toolbar-actions { display: flex; gap: 6px; padding: 2px 6px; background: rgba(0, 0, 0, 0.45); border-radius: 999px; }
.btn-action {
  color: var(--text-secondary); text-decoration: none;
  padding: 4px; display: inline-flex; align-items: center;
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast);
}
.btn-action:hover { color: var(--accent); text-decoration: none; }
.slideover-close {
  background: rgba(0, 0, 0, 0.45); border: none; color: var(--text-secondary); padding: 6px;
  cursor: pointer; display: inline-flex; align-items: center;
  border-radius: 999px;
  transition: color var(--transition-fast), background var(--transition-fast);
}
.slideover-close:hover { color: var(--text-primary); }

/* Body: the banner bleeds to the panel edges */
.slideover-body { --pad-x: 20px; --pad-y: 0px; padding: 0 var(--pad-x) 24px; overflow-wrap: break-word; }
.facts { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0 0 14px; }
.facts dt { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; color: var(--text-muted); }
.facts dd { margin: 0; font-size: 12px; color: var(--text-primary); }
.pc-experiences {
  display: flex; flex-wrap: wrap; align-items: center;
  gap: 5px; margin: 0 0 14px;
}
.experience-label { color: var(--accent); font-size: 8px; text-transform: uppercase; letter-spacing: 1px; margin-right: 3px; }
.experience-chip { color: var(--text-secondary); font-size: 10px; padding: 2px 7px; border: 1px solid var(--border); border-radius: 999px; }
.flat-stats { margin-bottom: 16px; }
.flat-stats :deep(header) { display: none; }
.flat-stats.encounter-stat-block { padding: 0; border: none; background: none; }
.flat-stats :deep(.stats) { display: flex; flex-wrap: wrap; gap: 4px 20px; border: none; background: none; }
.flat-stats :deep(.stats > div) { padding: 0; background: none; }
.flat-stats :deep(.stats dt) { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; color: var(--text-muted); }
.flat-stats :deep(.stats dd) { font-size: 17px; }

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
