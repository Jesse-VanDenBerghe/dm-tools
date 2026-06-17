<script setup lang="ts">
import { ArrowLeft, ExternalLink, X } from '@lucide/vue'
import { parseSceneSections, serializeSceneSections } from '~/server/utils/sceneSections'
import type { SceneSections } from '~/server/utils/sceneSections'

const route = useRoute()
const api = useApi()
const slideOver = useSlideOver()
const slug = route.params.slug as string

const { data: raw } = await useAsyncData(`scene-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; obsidianUri?: string }>(`/api/vault/scene/${slug}`)
)

const name = ref('')
const sceneType = ref('')
const hook = ref('')
const linkedEntities = ref<string[]>([])
const entityTypes = ref<Record<string, string>>({})
const sections = ref<SceneSections>({ readAloud: '', description: '', dmNotes: '', challenge: '', outcomes: '' })
const obsidianUri = ref('')
const saveStatus = ref<'saved' | 'saving' | 'idle'>('idle')

watch(raw, (entity) => {
  if (!entity) return
  name.value = String(entity.data.name ?? '')
  sceneType.value = String(entity.data.sceneType ?? '')
  hook.value = String(entity.data.hook ?? '')
  linkedEntities.value = Array.isArray(entity.data.linkedEntities)
    ? (entity.data.linkedEntities as string[]).map(e => String(e).replace(/^\[\[|\]\]$/g, ''))
    : []
  resolveEntityTypes(linkedEntities.value)
  sections.value = parseSceneSections(entity.body)
  obsidianUri.value = entity.obsidianUri ?? ''
}, { immediate: true })

const entitySearch = ref('')
const searchResults = ref<Array<{ slug: string; entityType: string; data: Record<string, unknown> }>>([])
const showSearchDropdown = ref(false)

function resolveEntityTypes(slugs: string[]) {
  for (const s of slugs) {
    if (entityTypes.value[s]) continue
    api.get<{ entityType: string }>(`/api/vault/resolve/${s}`)
      .then(r => { entityTypes.value[s] = r.entityType })
      .catch(() => {})
  }
}

function entityChipColor(entitySlug: string) {
  const type = entityTypes.value[entitySlug]
  if (!type) return {}
  const colors = useEntityColor(type)
  return { color: colors.value.color, borderColor: colors.value.color }
}

async function searchEntities() {
  const q = entitySearch.value.trim()
  if (q.length < 2) {
    searchResults.value = []
    showSearchDropdown.value = false
    return
  }
  searchResults.value = await api.get(`/api/vault/search?q=${encodeURIComponent(q)}`)
  showSearchDropdown.value = searchResults.value.length > 0
}

function addEntity(entitySlug: string, type?: string) {
  if (!linkedEntities.value.includes(entitySlug)) {
    linkedEntities.value.push(entitySlug)
    if (type) entityTypes.value[entitySlug] = type
    scheduleSave()
  }
  entitySearch.value = ''
  searchResults.value = []
  showSearchDropdown.value = false
}

function removeEntity(entitySlug: string) {
  linkedEntities.value = linkedEntities.value.filter(e => e !== entitySlug)
  scheduleSave()
}

function openEntitySlideOver(entitySlug: string) {
  api.get<{ entityType: string; slug: string }>(`/api/vault/resolve/${entitySlug}`)
    .then(resolved => slideOver.open(resolved.entityType, resolved.slug))
    .catch(() => {})
}

let saveTimer: ReturnType<typeof setTimeout> | null = null

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer)
  saveStatus.value = 'saving'
  saveTimer = setTimeout(() => save(), 500)
}

async function save() {
  const data: Record<string, unknown> = { name: name.value }
  if (sceneType.value) data.sceneType = sceneType.value
  if (hook.value) data.hook = hook.value
  if (linkedEntities.value.length) {
    data.linkedEntities = linkedEntities.value.map(s => `[[${s}]]`)
  }

  const content = serializeSceneSections(sections.value)

  try {
    await api.put(`/api/vault/scene/${slug}`, { data, content })
    saveStatus.value = 'saved'
  } catch {
    saveStatus.value = 'idle'
  }
}

const sceneTypes = ['combat', 'social', 'exploration', 'puzzle', 'roleplay', 'travel']
</script>

<template>
  <div class="scene-builder">
    <NuxtLink to="/world/scene" class="back-link"><ArrowLeft :size="14" /> Back to scenes</NuxtLink>

    <div class="builder-header">
      <div class="header-left">
        <div class="header-meta">
          <span class="entity-type">Scene</span>
          <select v-model="sceneType" class="scene-type-select" @change="scheduleSave">
            <option value="">-- Type --</option>
            <option v-for="t in sceneTypes" :key="t" :value="t">{{ t }}</option>
          </select>
        </div>
        <input
          v-model="name"
          class="name-input"
          placeholder="Scene name..."
          @input="scheduleSave"
        />
        <div class="slug-preview">slug: {{ slug }}</div>
      </div>
      <div class="header-actions">
        <a v-if="obsidianUri" :href="obsidianUri" class="btn-action"><ExternalLink :size="14" /> Open in Obsidian</a>
      </div>
    </div>

    <div class="hook-section">
      <div class="section-label accent">Hook / Trigger</div>
      <input
        v-model="hook"
        class="hook-input"
        placeholder="What triggers this scene? e.g. 'Players enter the tavern'"
        @input="scheduleSave"
      />
    </div>

    <div class="linked-section">
      <div class="section-label">Linked Entities</div>
      <div class="entity-chips">
        <span
          v-for="e in linkedEntities"
          :key="e"
          class="entity-chip"
          :style="entityChipColor(e)"
          @click="openEntitySlideOver(e)"
        >
          {{ e }}
          <button class="chip-remove" @click.stop="removeEntity(e)"><X :size="10" /></button>
        </span>
      </div>
      <div class="entity-search-wrapper">
        <input
          v-model="entitySearch"
          class="entity-search"
          placeholder="Search entities to link..."
          @input="searchEntities"
          @focus="showSearchDropdown = true"
          @blur="setTimeout(() => showSearchDropdown = false, 200)"
        />
        <div v-if="showSearchDropdown && searchResults.length" class="search-dropdown">
          <button
            v-for="r in searchResults"
            :key="r.slug"
            class="search-result"
            @mousedown.prevent="addEntity(r.slug, r.entityType)"
          >
            <span class="result-name">{{ r.data.name }}</span>
            <span class="result-type">{{ r.entityType }}</span>
          </button>
        </div>
      </div>
    </div>

    <div class="body-section">
      <div class="section-label">Read-Aloud</div>
      <textarea
        v-model="sections.readAloud"
        class="section-textarea read-aloud-textarea"
        rows="4"
        placeholder="Text to read aloud to your players..."
        @input="scheduleSave"
      />
    </div>

    <div class="body-section">
      <div class="section-label">Description</div>
      <textarea
        v-model="sections.description"
        class="section-textarea"
        rows="4"
        placeholder="General scene description, setting, atmosphere..."
        @input="scheduleSave"
      />
    </div>

    <div class="body-section">
      <div class="section-label">DM Notes</div>
      <textarea
        v-model="sections.dmNotes"
        class="section-textarea"
        rows="4"
        placeholder="Private notes: motivations, secrets, contingencies..."
        @input="scheduleSave"
      />
    </div>

    <div class="body-section">
      <div class="section-label">Challenge / Mechanics</div>
      <textarea
        v-model="sections.challenge"
        class="section-textarea"
        rows="4"
        placeholder="Combat stats, DCs, traps, puzzle solutions, rewards..."
        @input="scheduleSave"
      />
    </div>

    <div class="body-section">
      <div class="section-label">Possible Outcomes</div>
      <textarea
        v-model="sections.outcomes"
        class="section-textarea"
        rows="3"
        placeholder="How might this scene resolve? List the likely paths..."
        @input="scheduleSave"
      />
    </div>

    <div class="save-indicator">
      <span v-if="saveStatus === 'saving'" class="status-saving">Saving...</span>
      <span v-else-if="saveStatus === 'saved'" class="status-saved">Saved</span>
    </div>
  </div>
</template>

<style scoped>
.scene-builder { padding: 28px; max-width: 860px; }
.back-link {
  color: var(--text-muted); font-size: 13px; display: inline-flex; align-items: center;
  gap: 4px; margin-bottom: 16px; text-decoration: none;
  transition: color var(--transition-fast);
}
.back-link:hover { color: var(--accent); text-decoration: none; }

.builder-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
.header-left { flex: 1; }
.header-meta { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.entity-type { color: var(--accent); font-size: 11px; text-transform: uppercase; font-weight: 600; letter-spacing: 0.3px; }
.scene-type-select {
  background: var(--accent-bg); border: 1px solid var(--accent-border); border-radius: var(--radius-md);
  color: var(--accent); font-size: 11px; padding: 3px 8px; cursor: pointer; outline: none;
  transition: border-color var(--transition-fast);
}
.scene-type-select:focus { border-color: var(--accent); box-shadow: none; }
.name-input {
  font-size: 22px; font-weight: 700; color: var(--text-primary);
  background: none; border: none; border-bottom: 1px solid transparent;
  width: 100%; padding: 0 0 4px; outline: none;
  transition: border-bottom-color var(--transition-fast);
}
.name-input:focus { border-bottom-color: var(--accent); box-shadow: none; }
.slug-preview { color: var(--text-muted); font-size: 11px; margin-top: 4px; }
.header-actions { display: flex; gap: 6px; flex-shrink: 0; margin-left: 16px; }
.btn-action {
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: var(--radius-md);
  color: var(--text-muted); padding: 6px 12px; font-size: 12px; text-decoration: none;
  display: inline-flex; align-items: center; gap: 5px;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}
.btn-action:hover { color: var(--accent); border-color: var(--accent); text-decoration: none; }

.hook-section {
  background: var(--accent-bg); border: 1px solid var(--accent-border);
  border-radius: var(--radius-lg); padding: 16px 18px; margin-bottom: 18px;
}
.hook-input {
  width: 100%; background: rgba(0,0,0,0.2); border: 1px solid var(--accent-border);
  border-radius: var(--radius-sm); color: var(--text-primary); font-size: 14px; padding: 9px 12px; outline: none;
  transition: border-color var(--transition-fast);
}
.hook-input:focus { border-color: var(--accent); box-shadow: none; }

.section-label {
  color: var(--text-muted); font-size: 11px; text-transform: uppercase;
  font-weight: 600; margin-bottom: 8px; letter-spacing: 0.3px;
}
.section-label.accent { color: var(--accent); }

.linked-section { margin-bottom: 18px; }
.entity-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
.entity-chip {
  font-size: 12px; padding: 4px 10px; border-radius: var(--radius-md); cursor: pointer;
  display: flex; align-items: center; gap: 6px;
  background: var(--bg-tertiary); color: var(--text-secondary);
  border: 1px solid var(--border);
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.entity-chip:hover { border-color: var(--border-hover); background: var(--bg-hover); }
.chip-remove {
  background: none; border: none; color: var(--text-muted);
  padding: 0; cursor: pointer; display: flex; align-items: center;
  transition: color var(--transition-fast);
}
.chip-remove:hover { color: var(--red); }

.entity-search-wrapper { position: relative; }
.entity-search {
  width: 100%; background: var(--bg-tertiary); border: 1px dashed var(--border);
  border-radius: var(--radius-md); color: var(--text-primary); font-size: 12px;
  padding: 8px 10px; outline: none;
  transition: border-style var(--transition-fast), border-color var(--transition-fast);
}
.entity-search:focus { border-style: solid; border-color: var(--accent); box-shadow: none; }
.search-dropdown {
  position: absolute; top: 100%; left: 0; right: 0; z-index: 10;
  background: var(--bg-tertiary); border: 1px solid var(--border);
  border-radius: var(--radius-md); margin-top: 4px; overflow: hidden;
  max-height: 200px; overflow-y: auto; box-shadow: var(--shadow-md);
}
.search-result {
  display: flex; justify-content: space-between; align-items: center;
  width: 100%; padding: 8px 12px; font-size: 12px;
  color: var(--text-secondary); background: none; border: none;
  border-bottom: 1px solid var(--border); cursor: pointer; text-align: left;
  transition: background var(--transition-fast), color var(--transition-fast);
}
.search-result:last-child { border-bottom: none; }
.search-result:hover { background: var(--bg-secondary); color: var(--text-primary); }
.result-type { color: var(--text-muted); font-size: 11px; text-transform: uppercase; font-weight: 600; }

.body-section {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 18px; margin-bottom: 14px;
}
.section-textarea {
  width: 100%; background: rgba(0,0,0,0.2); border: 1px solid var(--border);
  border-radius: var(--radius-sm); color: var(--text-secondary); font-size: 13px;
  line-height: 1.7; padding: 10px 12px; resize: vertical; outline: none;
  font-family: inherit;
  transition: border-color var(--transition-fast);
}
.section-textarea:focus { border-color: var(--accent); box-shadow: none; }
.read-aloud-textarea { font-style: italic; color: var(--text-primary); border-left: 3px solid var(--accent); }

.save-indicator { display: flex; justify-content: flex-end; padding: 6px 0; }
.status-saving { color: var(--text-muted); font-size: 11px; font-style: italic; }
.status-saved { color: var(--accent); font-size: 11px; }
</style>
