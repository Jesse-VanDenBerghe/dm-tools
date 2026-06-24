<script setup lang="ts">
import { Search, XCircle, X } from '@lucide/vue'
import type { SceneBeat, SceneBeatOutcome, SceneOutcome, SessionBeatUsage } from '~/server/utils/db'

interface VaultScene {
  data: Record<string, unknown>
  body: string
  slug: string
}

interface ResolvedEntity {
  data: Record<string, unknown>
  slug: string
  type: string
}

const props = defineProps<{
  sceneData: VaultScene
  linkedEntities: ResolvedEntity[]
  beats: SceneBeat[]
  beatOutcomes: Record<number, SceneBeatOutcome[]>
  beatUsage: SessionBeatUsage[]
  sceneOutcomes: SceneOutcome[]
}>()

const emit = defineEmits<{
  'entity-action': [payload: { eventType: string; content: string; entityRef: string; entityType: string }]
  'beat-used': [beatId: number, outcomeId?: number, customOutcome?: string]
  'beat-unused': [beatId: number]
  deactivate: [outcome: string]
  cancel: []
  search: []
}>()

const showDeactivateDialog = ref(false)

const SCENE_TYPE_COLORS: Record<string, string> = {
  roleplay: '#508a70',
  social: '#508a70',
  combat: '#c85060',
  exploration: '#c89064',
  puzzle: '#9080b8',
  travel: '#5a9aaa',
}

const sceneName = computed(() => String(props.sceneData.data.name ?? props.sceneData.slug))
const sceneType = computed(() => String(props.sceneData.data.sceneType ?? ''))
const typeColor = computed(() => SCENE_TYPE_COLORS[sceneType.value] ?? 'var(--text-muted)')

const entitiesByType = computed(() => {
  const grouped: Record<string, ResolvedEntity[]> = {}
  for (const entity of props.linkedEntities) {
    const type = entity.type ?? 'unknown'
    if (!grouped[type]) grouped[type] = []
    grouped[type].push(entity)
  }
  return grouped
})

function isBeatUsed(beatId: number): boolean {
  return props.beatUsage.some(u => u.beatId === beatId)
}

function getBeatUsage(beatId: number): SessionBeatUsage | undefined {
  return props.beatUsage.find(u => u.beatId === beatId)
}

const beatsByAnchor = computed(() => {
  const map: Record<string, SceneBeat[]> = { __top__: [] }
  for (const beat of props.beats) {
    const key = beat.anchorHeader ?? '__top__'
    if (!map[key]) map[key] = []
    map[key].push(beat)
  }
  return map
})

const bodySections = computed(() => {
  const body = props.sceneData.body ?? ''
  const lines = body.split('\n')
  const sections: Array<{ header: string | null; headerLine: string; bodyContent: string }> = []
  let currentHeader: string | null = null
  let currentHeaderLine = ''
  let currentLines: string[] = []

  for (const line of lines) {
    const headerMatch = line.match(/^#{1,4}\s+(.+)/)
    if (headerMatch) {
      sections.push({ header: currentHeader, headerLine: currentHeaderLine, bodyContent: currentLines.join('\n') })
      currentHeader = headerMatch[1].trim()
      currentHeaderLine = line
      currentLines = []
    } else {
      currentLines.push(line)
    }
  }
  sections.push({ header: currentHeader, headerLine: currentHeaderLine, bodyContent: currentLines.join('\n') })
  return sections
})

function handleBeatUse(beatId: number, outcomeId?: number, customOutcome?: string) {
  emit('beat-used', beatId, outcomeId, customOutcome)
}
</script>

<template>
  <div class="scene-view">
    <!-- Scene header -->
    <div class="scene-header">
      <span v-if="sceneType" class="scene-type" :style="{ color: typeColor }">{{ sceneType }}</span>
      <h2 class="scene-name">{{ sceneName }}</h2>
    </div>

    <!-- Entity quick-action bar -->
    <div v-if="linkedEntities.length > 0" class="entity-bar">
      <template v-for="(entities, type) in entitiesByType" :key="type">
        <EntityActionMenu
          v-for="entity in entities"
          :key="entity.slug"
          :entity="{ slug: entity.slug, type: String(type), name: String(entity.data.name ?? entity.slug) }"
          @action="emit('entity-action', $event)"
        />
      </template>
    </div>

    <!-- Top beats (before any header) -->
    <div v-if="beatsByAnchor.__top__?.length" class="beats-group">
      <InlineBeat
        v-for="beat in beatsByAnchor.__top__"
        :key="beat.id"
        :beat="beat"
        :outcomes="beatOutcomes[beat.id] ?? []"
        :used="isBeatUsed(beat.id)"
        :usage="getBeatUsage(beat.id)"
        @use="handleBeatUse"
        @unuse="(id: number) => emit('beat-unused', id)"
      />
    </div>

    <!-- Scene body with inline beats -->
    <div class="scene-body">
      <template v-for="(section, i) in bodySections" :key="i">
        <template v-if="!section.header">
          <WikilinkBody v-if="section.bodyContent.trim()" :text="section.bodyContent" />
        </template>
        <template v-else>
          <WikilinkBody v-if="section.headerLine" :text="section.headerLine" />
          <div v-if="beatsByAnchor[section.header]?.length" class="beats-group">
            <InlineBeat
              v-for="beat in beatsByAnchor[section.header]"
              :key="beat.id"
              :beat="beat"
              :outcomes="beatOutcomes[beat.id] ?? []"
              :used="isBeatUsed(beat.id)"
              :usage="getBeatUsage(beat.id)"
              @use="handleBeatUse"
              @unuse="(id: number) => emit('beat-unused', id)"
            />
          </div>
          <WikilinkBody v-if="section.bodyContent.trim()" :text="section.bodyContent" />
        </template>
      </template>
    </div>

    <!-- Bottom bar -->
    <div class="scene-bottom">
      <button class="search-btn" @click="emit('search')">
        <Search :size="14" />
        Search Entities
      </button>
      <button class="cancel-btn" @click="emit('cancel')">
        <X :size="14" />
        Cancel
      </button>
      <button class="deactivate-btn" @click="showDeactivateDialog = true">
        <XCircle :size="14" />
        Deactivate Scene
      </button>
    </div>

    <SceneDeactivateDialog
      :visible="showDeactivateDialog"
      :scene-name="sceneName"
      :outcomes="sceneOutcomes"
      @confirm="(outcome: string) => { showDeactivateDialog = false; emit('deactivate', outcome) }"
      @cancel="showDeactivateDialog = false"
    />
  </div>
</template>

<style scoped>
.scene-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
}

.scene-header {
  text-align: center;
  padding: 8px 0 12px;
  position: relative;
}
.scene-header::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.35), transparent);
}
.scene-type {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 2px;
}
.scene-name {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 400;
  color: var(--text-primary);
  margin: 4px 0 0;
}

.entity-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px 0;
}

.beats-group {
  display: flex;
  flex-direction: column;
}

.scene-body {
  flex: 1;
  overflow-y: auto;
  font-size: 14px;
  color: var(--text-secondary);
  line-height: 1.7;
}

.scene-bottom {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding-top: 8px;
  position: relative;
}
.scene-bottom::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.25), transparent 80%);
}

.search-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 12px;
  padding: 6px 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: color var(--transition-fast);
}
.search-btn:hover { color: var(--accent); }

.deactivate-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 12px;
  padding: 6px 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: color var(--transition-fast);
}
.deactivate-btn:hover { color: var(--red); }

.cancel-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 12px;
  padding: 6px 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: color var(--transition-fast);
}
.cancel-btn:hover { color: var(--text-secondary); }
</style>
