<script setup lang="ts">
import { XCircle, X } from '@lucide/vue'
import type { SceneBeat, SceneBeatOutcome, SceneOutcome, SessionBeatUsage } from '~/server/utils/db'

import type { VaultScene, ResolvedEntity } from '~/types/entities'
import { SCENE_TYPE_COLORS } from '~/types/entities'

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
}>()

const showDeactivateDialog = ref(false)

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
      <div class="scene-title">
        <span class="scene-type ui-label" :style="{ color: typeColor }">{{ sceneType ? `${sceneType} · ` : '' }}Active scene</span>
        <h2 class="scene-name">{{ sceneName }}</h2>
      </div>
      <div class="scene-actions">
        <button class="cancel-btn ui-text-btn" title="Undo activating this scene" @click="emit('cancel')">
          <X :size="14" />
          Cancel
        </button>
        <button class="deactivate-btn ui-btn-outline" @click="showDeactivateDialog = true">
          <XCircle :size="14" />
          Close scene
        </button>
      </div>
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

    <!-- table art and stat blocks for the scene, passed in by the run page -->
    <slot />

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
/* labels and buttons from assets/css/ui.css; here only the scene layout */
/* the whole scene scrolls as one (the run tab area scrolls); nothing here is pinned */
.scene-view { display: flex; flex-direction: column; gap: 16px; }
.scene-header { padding: 4px 0 14px; position: relative; display: flex; align-items: flex-end; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; }
.scene-title { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.scene-actions { display: flex; align-items: center; gap: 20px; }
.scene-header::after {
  content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 1px;
  background: linear-gradient(90deg, var(--accent-line-strong), transparent 80%);
}
.scene-name { font-family: var(--font-display); font-size: 30px; font-weight: 400; line-height: 1.15; color: var(--text-primary); margin: 0; }
.entity-bar { display: flex; flex-wrap: wrap; gap: 8px; }
.beats-group { display: flex; flex-direction: column; }
.scene-body { font-size: 14px; color: var(--text-secondary); line-height: 1.7; }
.cancel-btn, .deactivate-btn { display: inline-flex; align-items: center; gap: 6px; }
.deactivate-btn:hover:not(:disabled) { color: var(--red); border-color: color-mix(in srgb, var(--red) 45%, transparent); }
</style>
