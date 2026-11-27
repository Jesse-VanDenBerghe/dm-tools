<script setup lang="ts">
import { ExternalLink, ArrowRight, Minus, X } from '@lucide/vue'
import { isEncounterEntityType, npcStatBlock } from '~/utils/encounter'
import { entityFacts } from '~/utils/entityFacts'
import { artOwnerType } from '~/utils/artOwner'
import { ENTITY_TYPE_ICONS } from '~/types/entities'

const { state, close, select, closeTab, setTabName, minimize } = useSlideOver()
const banner = ref<{ art: { url: string } | null } | null>(null)
const revealOwner = computed(() => {
  const ownerType = artOwnerType(state.value.entityType)
  return ownerType && state.value.entitySlug ? { ownerType, ownerRef: state.value.entitySlug } : null
})
const entity = ref<{ data: Record<string, unknown>; body: string; obsidianUri?: string } | null>(null)
const api = useApi()
const route = useRoute()
const encounterType = computed(() => isEncounterEntityType(state.value.entityType) ? state.value.entityType : null)
const npcStats = computed(() => state.value.entityType === 'npc' && entity.value ? npcStatBlock({ ...entity.value.data, slug: state.value.entitySlug }) : null)
const sceneEditable = computed(() => /^\/sessions\/\d+\/prep\/?$/.test(route.path) || route.path.startsWith('/world/'))

// closing several tabs asks first; one tab closes like its own ×
const confirmingClose = ref(false)
function requestCloseAll() {
  if (state.value.tabs.length > 1) confirmingClose.value = true
  else close()
}
const confirmBtn = ref<HTMLButtonElement | null>(null)
watch(confirmingClose, async (open) => { if (open) { await nextTick(); confirmBtn.value?.focus() } })
function confirmCloseAll() {
  confirmingClose.value = false
  close()
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && confirmingClose.value) {
    confirmingClose.value = false
    event.preventDefault()
    return
  }
  // Esc only hides the panel; the topbar button brings the tabs back
  if (event.key === 'Escape' && state.value.isOpen && !event.defaultPrevented) {
    minimize()
  }
}

onMounted(() => document.addEventListener('keydown', handleKeydown))
onUnmounted(() => document.removeEventListener('keydown', handleKeydown))

watch(() => [state.value.entityType, state.value.entitySlug], async ([type, slug]) => {
  if (type && slug) {
    entity.value = null
    const loaded = await api.get<{ data: Record<string, unknown>; body: string; obsidianUri?: string }>(`/api/vault/${type}/${slug}`)
    // a tab switched to while this loaded wins
    if (state.value.entityType !== type || state.value.entitySlug !== slug) return
    entity.value = loaded
    setTabName(type, slug, String(loaded.data.name ?? slug))
  } else {
    entity.value = null
  }
})

const tabColor = (type: string) => useEntityColor(type).value.color
// tabs shrink to fit; when they still overflow, keep the active one in view
const tabsEl = ref<HTMLElement | null>(null)
watch(() => [state.value.entityType, state.value.entitySlug, state.value.tabs.length], async () => {
  await nextTick()
  tabsEl.value?.querySelector('.slideover-tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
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
      <div ref="tabsEl" class="slideover-tabs" role="tablist" aria-label="Open entities">
        <div
          v-for="(tab, i) in state.tabs" :key="`${tab.entityType}:${tab.entitySlug}`"
          class="slideover-tab" :class="{ active: tab.entityType === state.entityType && tab.entitySlug === state.entitySlug }"
          :style="{ '--tab-color': tabColor(tab.entityType) }"
        >
          <button
            type="button" role="tab" class="tab-label"
            :aria-selected="tab.entityType === state.entityType && tab.entitySlug === state.entitySlug"
            :title="tab.name ?? tab.entitySlug"
            @click="select(i)" @auxclick.middle="closeTab(i)"
          >
            <component :is="ENTITY_TYPE_ICONS[tab.entityType]" v-if="ENTITY_TYPE_ICONS[tab.entityType]" :size="12" />
            <span class="tab-name">{{ tab.name ?? tab.entitySlug }}</span>
          </button>
          <button type="button" class="tab-close" :aria-label="`Close ${tab.name ?? tab.entitySlug}`" @click="closeTab(i)"><X :size="11" /></button>
        </div>
        <button class="slideover-close" title="Minimize (Esc)" aria-label="Minimize" @click="minimize"><Minus :size="14" /></button>
        <button class="slideover-close" title="Close all" aria-label="Close all tabs" @click="requestCloseAll"><X :size="14" /></button>
      </div>
      <div class="slideover-inner">
        <!-- actions bar -->
        <div class="slideover-toolbar">
          <div class="toolbar-actions">
            <RevealToggle :owner="revealOwner" :art-url="banner?.art?.url" :name="String(entity?.data.name ?? '')" />
            <a v-if="entity?.obsidianUri" :href="entity.obsidianUri" class="btn-action" title="Open in Obsidian"><ExternalLink :size="13" /></a>
            <NuxtLink v-if="detailPath" :to="detailPath" class="btn-action" title="Full detail page"><ArrowRight :size="13" /></NuxtLink>
          </div>
        </div>

        <div v-if="entity" :key="entityKey" class="slideover-body">
          <EntityBanner ref="banner" :entity-type="state.entityType!" :slug="state.entitySlug!" :data="entity.data" compact />
          <dl v-if="facts.length" class="facts">
            <div v-for="fact in facts" :key="fact.label" class="fact"><dt class="ui-label">{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div>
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
            <span class="experience-label ui-label ui-label-accent">Experiences</span>
            <span v-for="experience in pcExperiences" :key="experience" class="experience-chip ui-chip">{{ experience }}</span>
          </div>

          <!-- Body content -->
          <div v-if="entity.body" class="body-content">
            <WikilinkBody :text="entity.body" />
          </div>

          <!-- Attachments -->
          <div v-if="entity.data.image" class="attachments">
            <h3 class="section-label ui-section-heading">Attachments</h3>
            <a :href="`/api/vault/${state.entityType}/${state.entitySlug}/image/${entity.data.image}`" target="_blank" class="attachment-item">
              <img :src="`/api/vault/${state.entityType}/${state.entitySlug}/image/${entity.data.image}`" :alt="String(entity.data.image)" />
              <span class="attachment-name ui-muted">{{ entity.data.image }}</span>
            </a>
          </div>
        </div>
      </div>
      <Teleport to="body">
        <div v-if="confirmingClose" class="ui-dialog-backdrop" @click.self="confirmingClose = false">
          <div class="ui-dialog narrow" role="alertdialog" aria-modal="true" aria-labelledby="close-tabs-title">
            <h3 id="close-tabs-title" class="ui-dialog-title">Close all {{ state.tabs.length }} tabs?</h3>
            <footer class="ui-dialog-foot">
              <button type="button" class="ui-text-btn" @click="confirmingClose = false">Cancel</button>
              <button ref="confirmBtn" type="button" class="ui-btn-outline" @click="confirmCloseAll">Close all</button>
            </footer>
          </div>
        </div>
      </Teleport>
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
  background: linear-gradient(180deg, var(--accent-line-strong), var(--accent-bg) 70%, transparent);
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
  padding: 10px 16px; position: absolute; top: var(--tabs-h); left: 0; right: 0; z-index: 2;
}
.toolbar-actions { display: flex; gap: 6px; padding: 2px 6px; background: rgba(0, 0, 0, 0.45); border-radius: 999px; }
.btn-action {
  color: var(--text-secondary); text-decoration: none;
  padding: 4px; display: inline-flex; align-items: center;
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast);
}
.btn-action:hover { color: var(--accent); text-decoration: none; }
/* Tabs: one per opened entity, the active one underlined in its type colour */
.slideover { --tabs-h: 36px; }
.slideover-tabs {
  display: flex; align-items: stretch; flex-shrink: 0; height: var(--tabs-h); padding: 0 8px 0 12px; gap: 2px;
  overflow-x: auto; scrollbar-width: none;
}
.slideover-tabs::after {
  content: ''; position: absolute; top: calc(var(--tabs-h) - 1px); left: 0; right: 0; height: 1px; pointer-events: none;
  background: linear-gradient(90deg, var(--accent-line), transparent 80%);
}
.slideover-tab {
  position: relative; display: flex; align-items: center; flex: 0 1 auto; min-width: 96px; max-width: 170px;
  color: var(--text-muted); transition: color var(--transition-fast);
}
.slideover-tab:hover, .slideover-tab.active { color: var(--text-primary); }
.slideover-tab.active::after { content: ''; position: absolute; left: 6px; right: 6px; bottom: 0; height: 2px; background: var(--tab-color); }
.tab-label {
  display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 4px 0 8px; height: 100%;
  background: none; border: none; color: inherit; font: inherit; font-size: 12px; cursor: pointer;
}
.tab-label :deep(svg) { color: var(--tab-color); flex-shrink: 0; }
.tab-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tab-close {
  display: inline-flex; padding: 3px; margin-right: 4px; background: none; border: none; border-radius: 999px;
  color: var(--text-muted); cursor: pointer; opacity: 0; transition: opacity var(--transition-fast);
}
.slideover-tab:hover .tab-close, .slideover-tab.active .tab-close, .tab-close:focus-visible { opacity: 1; }
.tab-close:hover { color: var(--text-primary); }
.slideover-close {
  margin-left: auto; align-self: center; flex-shrink: 0;
  background: none; border: none; color: var(--text-secondary); padding: 6px;
  cursor: pointer; display: inline-flex; align-items: center;
  border-radius: 999px;
  transition: color var(--transition-fast), background var(--transition-fast);
}
.slideover-close:hover { color: var(--text-primary); }
.slideover-close + .slideover-close { margin-left: 0; }

/* Body: the banner bleeds to the panel edges */
.slideover-body { --pad-x: 20px; --pad-y: 0px; padding: 0 var(--pad-x) 24px; overflow-wrap: break-word; }
.facts { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0 0 14px; }
.facts dt { margin-bottom: 2px; } /* text style from .ui-label */
.facts dd { margin: 0; font-size: 13px; color: var(--text-primary); }
.pc-experiences {
  display: flex; flex-wrap: wrap; align-items: center;
  gap: 5px; margin: 0 0 14px;
}
.experience-label { margin-right: 3px; } /* text style from .ui-label */
.experience-chip { font-size: 11px; padding: 2px 8px; } /* chip look from .ui-chip */
.flat-stats { margin-bottom: 16px; }
.flat-stats :deep(header) { display: none; }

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
  background: linear-gradient(90deg, var(--accent-line), transparent 50%);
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
  border-left: 2px solid var(--accent-line-strong);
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
.attachments { margin-top: 8px; }
.section-label { font-size: 15px; margin-bottom: 10px; } /* heading look from .ui-section-heading */
.attachment-item { display: inline-block; text-decoration: none; }
.attachment-item img {
  max-width: 100%; max-height: 180px; border-radius: var(--radius-md); display: block;
  transition: opacity var(--transition-fast);
}
.attachment-item img:hover { opacity: 0.85; }
.attachment-name { margin-top: 4px; display: block; }
</style>
