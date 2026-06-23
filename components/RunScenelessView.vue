<script setup lang="ts">
import { Play, Search, Check } from '@lucide/vue'
import type { SessionFlowBlock } from '~/server/utils/db'

interface VaultScene {
  data: Record<string, unknown>
  body: string
  slug: string
}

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
  'search': []
}>()

function sceneName(slug: string): string {
  return String(props.sceneDataMap[slug]?.data?.name ?? slug)
}

function sceneType(slug: string): string {
  return String(props.sceneDataMap[slug]?.data?.sceneType ?? '')
}

const SCENE_TYPE_COLORS: Record<string, string> = {
  roleplay: '#508a70',
  social: '#508a70',
  combat: '#c85060',
  exploration: '#c89064',
  puzzle: '#9080b8',
  travel: '#5a9aaa',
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
    <div class="flow-header">
      <span class="flow-title">Session Flow</span>
      <button class="search-btn" @click="emit('search')">
        <Search :size="13" /> Search Entities
      </button>
    </div>

    <div v-if="flowBlocks.length === 0" class="flow-empty">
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
              <span v-if="sceneType(block.sceneSlug!)" class="scene-block-type" :style="{ color: typeColor(block.sceneSlug!) }">
                {{ sceneType(block.sceneSlug!) }}
              </span>
              <span v-if="block.blockType === 'backup'" class="backup-label">Backup</span>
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
              class="activate-btn"
              @click.stop="emit('activate-scene', block.sceneSlug!, sceneName(block.sceneSlug!))"
            >
              <Play :size="12" /> Activate
            </button>
          </template>
        </div>
      </div>
    </div>

    <!-- Recent entities -->
    <div v-if="recentEntities.length > 0" class="recent-entities">
      <div class="recent-header">Recent Entities</div>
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
.recent-header {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--text-muted);
  margin-bottom: 8px;
}
.recent-bar { display: flex; flex-wrap: wrap; gap: 6px; }

.flow-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.flow-title {
  font-family: var(--font-display);
  font-size: 16px;
  color: var(--accent);
}
.search-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 12px;
  padding: 5px 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: color var(--transition-fast);
}
.search-btn:hover { color: var(--accent); }

.flow-empty {
  color: var(--text-muted);
  font-size: 13px;
  font-style: italic;
  text-align: center;
  padding: 30px 0;
}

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
  background: rgba(208, 152, 92, 0.06);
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
  margin-top: 13px;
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
  padding: 8px 14px;
  border-left: 2px solid var(--accent);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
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
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.15), transparent 60%);
}
.flow-block-content:hover { background: rgba(208, 152, 92, 0.04); }
.block-backup .flow-block-content {
  border-left-style: dashed;
  border-left-color: var(--text-muted);
}
.block-note .flow-block-content { border-left-color: transparent; }

.note-content { font-size: 13px; color: var(--text-secondary); line-height: 1.5; }

.scene-block-header { display: flex; align-items: center; gap: 8px; }
.scene-block-type {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1.5px;
}
.backup-label {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--text-muted);
}

.scene-block-name {
  font-family: var(--font-display);
  font-size: 15px;
  color: var(--text-primary);
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}
.scene-block-name:hover { color: var(--accent); }
.completed-icon { color: var(--green); }

.scene-outcome-text {
  font-size: 12px;
  color: var(--green);
  margin-top: 2px;
  font-style: italic;
}

.activate-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 11px;
  padding: 4px 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  transition: color var(--transition-fast);
}
.activate-btn:hover { color: var(--accent); }
</style>
