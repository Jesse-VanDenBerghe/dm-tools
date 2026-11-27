<script setup lang="ts">
import { Play, Check } from '@lucide/vue'
import type { SessionFlowBlock } from '~/server/utils/db'

import type { VaultScene } from '~/types/entities'
import { SCENE_TYPE_COLORS } from '~/types/entities'

interface RecentEntity {
  slug: string
  type: string
  name: string
}

const props = defineProps<{
  flowBlocks: SessionFlowBlock[]
  sceneDataMap: Record<string, VaultScene>
  completedScenes: Set<string>
  sceneOutcomesMap: Record<string, string>
  recentEntities: RecentEntity[]
}>()

const emit = defineEmits<{
  'activate-scene': [sceneSlug: string, sceneName: string]
  'entity-action': [payload: { eventType: string; content: string; entityRef: string }]
  'open-scene': [sceneSlug: string]
}>()

function sceneName(slug: string): string {
  return String(props.sceneDataMap[slug]?.data?.name ?? slug)
}

function sceneType(slug: string): string {
  return String(props.sceneDataMap[slug]?.data?.sceneType ?? '')
}

function typeColor(slug: string): string {
  return SCENE_TYPE_COLORS[sceneType(slug)] ?? 'var(--text-muted)'
}

const nextSceneIndex = computed(() => {
  return props.flowBlocks.findIndex(b =>
    (b.blockType === 'scene' || b.blockType === 'backup') &&
    b.sceneSlug &&
    !props.completedScenes.has(b.sceneSlug)
  )
})
</script>

<template>
  <div class="sceneless-view">
    <h2 class="flow-header ui-section-heading">
      <span class="flow-title">Session flow</span>
    </h2>

    <div v-if="flowBlocks.length === 0" class="flow-empty ui-muted">
      No session flow prepared. Search for entities or activate a scene from prep.
    </div>

    <div v-else class="flow-list">
      <div
        v-for="(block, i) in flowBlocks"
        :key="block.id"
        class="flow-block"
        :class="{
          'block-scene': block.blockType === 'scene',
          'block-backup': block.blockType === 'backup',
          'block-note': block.blockType === 'note',
          'block-completed': block.sceneSlug && completedScenes.has(block.sceneSlug),
          'block-next': i === nextSceneIndex,
        }"
      >
        <div class="flow-rail">
          <span
            class="rail-dot"
            :class="{ 'dot-backup': block.blockType === 'backup', 'dot-note': block.blockType === 'note', 'dot-completed': block.sceneSlug && completedScenes.has(block.sceneSlug) }"
            :style="block.sceneSlug && block.blockType === 'scene' ? { background: typeColor(block.sceneSlug) } : undefined"
          />
        </div>
        <div
          class="flow-block-content"
          :style="block.sceneSlug && block.blockType === 'scene' ? { borderLeftColor: typeColor(block.sceneSlug) } : undefined"
        >
          <template v-if="block.blockType === 'note'">
            <div class="note-content">{{ block.content }}</div>
          </template>

          <template v-else>
            <div class="scene-block-header">
              <span v-if="sceneType(block.sceneSlug!)" class="scene-block-type ui-label" :style="{ color: typeColor(block.sceneSlug!) }">
                {{ sceneType(block.sceneSlug!) }}
              </span>
              <span v-if="block.blockType === 'backup'" class="backup-label ui-label">Backup</span>
            </div>
            <div class="scene-block-name" @click="emit('open-scene', block.sceneSlug!)">
              <Check v-if="block.sceneSlug && completedScenes.has(block.sceneSlug)" :size="14" class="completed-icon" />
              {{ sceneName(block.sceneSlug!) }}
            </div>
            <div v-if="block.sceneSlug && completedScenes.has(block.sceneSlug) && sceneOutcomesMap[block.sceneSlug]" class="scene-outcome-text">
              {{ sceneOutcomesMap[block.sceneSlug] }}
            </div>
            <button
              v-if="!block.sceneSlug || !completedScenes.has(block.sceneSlug)"
              type="button"
              class="activate-btn ui-text-btn"
              @click.stop="emit('activate-scene', block.sceneSlug!, sceneName(block.sceneSlug!))"
            >
              <Play :size="14" /> Activate
            </button>
          </template>
        </div>
      </div>
    </div>

    <!-- Recent entities -->
    <div v-if="recentEntities.length > 0" class="recent-entities">
      <div class="recent-header ui-label">Recent entities</div>
      <div class="recent-bar">
        <EntityActionMenu
          v-for="entity in recentEntities"
          :key="entity.slug"
          :entity="entity"
          @action="emit('entity-action', $event)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.sceneless-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.recent-entities { margin-top: 16px; }
.recent-header { margin-bottom: 10px; }
.recent-bar { display: flex; flex-wrap: wrap; gap: 6px; }

.flow-header { margin-top: 0; }
.flow-empty { font-size: 13px; padding: 12px 0; }

.flow-list {
  display: flex;
  flex-direction: column;
  position: relative;
  padding-bottom: 20px;
}
.flow-list::before {
  content: '';
  position: absolute;
  top: 16px;
  left: 5px;
  bottom: 0;
  width: 1px;
  background: linear-gradient(180deg, rgba(208, 152, 92, 0.35) 0%, rgba(208, 152, 92, 0.15) 70%, transparent 100%);
  pointer-events: none;
}

.flow-block {
  display: flex;
  gap: 12px;
  position: relative;
}
.flow-block.block-completed { opacity: 0.5; }
.flow-block.block-next .flow-block-content {
  background: linear-gradient(90deg, var(--accent-bg), transparent 85%);
}

/* Timeline rail */
.flow-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 12px;
  flex-shrink: 0;
  position: relative;
  z-index: 1;
}
.rail-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  flex-shrink: 0;
  margin-top: 17px;
  transition: background var(--transition-fast), box-shadow var(--transition-fast);
}
.block-next .rail-dot {
  box-shadow: 0 0 6px rgba(208, 152, 92, 0.5);
}
.dot-backup {
  background: none !important;
  border: 1.5px solid var(--text-muted);
  width: 7px;
  height: 7px;
}
.dot-note {
  width: 5px;
  height: 5px;
  border-radius: 1px;
  transform: rotate(45deg);
  background: rgba(208, 152, 92, 1) !important;
}
.dot-completed {
  opacity: 0.5;
}

.flow-block-content {
  flex: 1;
  padding: 12px 14px;
  border-left: 2px solid var(--accent);
  transition: background var(--transition-base);
  position: relative;
}
.flow-block-content::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 2px;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, var(--accent-line), transparent 80%);
}
.flow-block-content:hover { background: rgba(208, 152, 92, 0.04); }
.block-backup .flow-block-content {
  border-left-style: dashed;
  border-left-color: var(--text-muted);
}
.block-note .flow-block-content { border-left-color: transparent; }

.note-content { font-size: 14px; color: var(--text-secondary); line-height: 1.55; }

.scene-block-header { display: flex; align-items: center; gap: 8px; }


.scene-block-name {
  font-family: var(--font-display);
  font-size: 17px;
  color: var(--text-primary);
  margin-top: 3px;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}
.scene-block-name:hover { color: var(--accent); }
.completed-icon { color: var(--green); }

.scene-outcome-text {
  font-size: 13px;
  color: var(--green);
  margin-top: 3px;
  font-style: italic;
}

.activate-btn { margin-top: 6px; }
.activate-btn:hover { color: var(--accent); }
</style>
