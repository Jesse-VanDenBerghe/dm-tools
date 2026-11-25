<script setup lang="ts">
import { Search, GripVertical, ChevronUp, ChevronDown } from '@lucide/vue'
import type { VaultScene } from '~/types/entities'
import { SCENE_TYPE_COLORS } from '~/types/entities'

const props = defineProps<{ sessionId: number }>()

type Lane = 'unused' | 'scene' | 'backup'
interface SceneCard {
  slug: string
  blockId?: number
  name: string
  sceneType: string
  hook: string
}

const columns: Array<{ key: Lane; title: string; description: string; empty: string }> = [
  { key: 'unused', title: 'Unused', description: 'Available in this campaign', empty: 'No unused scenes. Create a scene in the world library.' },
  { key: 'scene', title: 'Primary', description: 'Planned scenes, in run order', empty: 'Move scenes here to plan your session.' },
  { key: 'backup', title: 'Backup', description: 'Ready if the session takes a turn', empty: 'Keep alternate scenes here for improvising.' },
]

const api = useApi()
const { open: openSlideOver } = useSlideOver()
const { onDataChanged } = useAiChat()
const injected = inject<ReturnType<typeof useSessionFlow> | null>('sessionFlow', null)
const { blocks, moveScene, refresh } = injected ?? useSessionFlow(props.sessionId)

const allScenes = ref<VaultScene[]>([])
const board = ref<HTMLElement | null>(null)
const search = ref('')
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const draggedSlug = ref<string | null>(null)
const dropTarget = ref<{ lane: Lane; beforeBlockId?: number } | null>(null)

const sceneMap = computed(() => new Map(allScenes.value.map(scene => [scene.slug, scene])))
const selectedSlugs = computed(() => new Set(blocks.value.filter(b => b.sceneSlug).map(b => b.sceneSlug)))
const existingNotes = computed(() => blocks.value.filter(b => b.blockType === 'note'))

function cardFor(slug: string, blockId?: number): SceneCard {
  const data = sceneMap.value.get(slug)?.data
  return {
    slug,
    blockId,
    name: String(data?.name ?? slug),
    sceneType: String(data?.sceneType ?? ''),
    hook: String(data?.hook ?? ''),
  }
}

const unusedScenes = computed(() => allScenes.value
  .filter(scene => !selectedSlugs.value.has(scene.slug) && !['draft', 'retired'].includes(String(scene.data.status)))
  .map(scene => cardFor(scene.slug))
  .sort((a, b) => a.name.localeCompare(b.name)),
)

const laneCards = computed<Record<Lane, SceneCard[]>>(() => ({
  unused: unusedScenes.value.filter(scene =>
    `${scene.name} ${scene.sceneType} ${scene.hook}`.toLowerCase().includes(search.value.trim().toLowerCase()),
  ),
  scene: blocks.value.filter(b => b.blockType === 'scene' && b.sceneSlug).map(b => cardFor(b.sceneSlug!, b.id)),
  backup: blocks.value.filter(b => b.blockType === 'backup' && b.sceneSlug).map(b => cardFor(b.sceneSlug!, b.id)),
}))

async function loadScenes() {
  loading.value = true
  error.value = ''
  try {
    const [scenes] = await Promise.all([
      api.get<VaultScene[]>('/api/vault/entities?type=scene'),
      injected ? Promise.resolve() : refresh(),
    ])
    allScenes.value = scenes
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not load the scene board.'
  } finally {
    loading.value = false
  }
}

onMounted(loadScenes)
onDataChanged(loadScenes)

async function moveCard(slug: string, lane: Lane, beforeBlockId?: number) {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await moveScene(slug, lane, beforeBlockId)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not move the scene.'
    try {
      await refresh()
    } catch (refreshCause) {
      error.value += ` Could not reload the board: ${refreshCause instanceof Error ? refreshCause.message : 'refresh failed'}.`
    }
  } finally {
    saving.value = false
  }
}

async function moveAdjacent(slug: string, lane: Lane, direction: -1 | 1) {
  if (saving.value) return
  const destination = columns[columns.findIndex(column => column.key === lane) + direction]
  if (!destination) return
  await moveCard(slug, destination.key)
  await nextTick()
  const title = [...(board.value?.querySelectorAll<HTMLButtonElement>('.scene-name-link') ?? [])]
    .find(button => button.dataset.sceneSlug === slug)
  title?.focus()
}

function moveUp(lane: Lane, index: number) {
  const cards = laneCards.value[lane]
  const card = cards[index]
  const previous = cards[index - 1]
  if (card && previous) void moveCard(card.slug, lane, previous.blockId)
}

function moveDown(lane: Lane, index: number) {
  const cards = laneCards.value[lane]
  const card = cards[index]
  if (card && index < cards.length - 1) void moveCard(card.slug, lane, cards[index + 2]?.blockId)
}

function startDrag(slug: string, event: DragEvent) {
  if (saving.value) {
    event.preventDefault()
    return
  }
  draggedSlug.value = slug
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', slug)
  }
}

function dragOver(lane: Lane, event: DragEvent, beforeBlockId?: number) {
  if (!draggedSlug.value || saving.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dropTarget.value = { lane, beforeBlockId }
}

function endDrag() {
  draggedSlug.value = null
  dropTarget.value = null
}

function leaveColumn(event: DragEvent) {
  const column = event.currentTarget
  if (column instanceof HTMLElement && (!(event.relatedTarget instanceof Node) || !column.contains(event.relatedTarget))) {
    dropTarget.value = null
  }
}

function dropScene(lane: Lane, beforeBlockId?: number) {
  const slug = draggedSlug.value
  endDrag()
  if (slug) void moveCard(slug, lane, beforeBlockId)
}
</script>

<template>
  <div ref="board" class="scene-planning" :aria-busy="loading || saving">
    <div class="board-toolbar">
      <p>Drag scenes between columns. Click a title to preview.</p>
      <span v-if="saving" class="save-status" role="status">Saving...</span>
    </div>

    <div v-if="error" class="board-error" role="alert">
      <span>{{ error }}</span>
      <button type="button" :disabled="loading || saving" @click="loadScenes">Reload scenes</button>
    </div>
    <p v-if="loading" class="board-loading" role="status">Loading scenes...</p>

    <div v-else class="scene-board">
      <section
        v-for="column in columns"
        :key="column.key"
        class="board-column"
        :class="[
          `column-${column.key}`,
          { 'column-drop': dropTarget?.lane === column.key && dropTarget.beforeBlockId === undefined },
        ]"
        :aria-label="`${column.title} scenes`"
        @dragover="dragOver(column.key, $event)"
        @dragleave="leaveColumn"
        @drop.prevent="dropScene(column.key)"
      >
        <header class="column-header">
          <div class="column-heading">
            <h3>{{ column.title }}</h3>
            <span class="column-count">{{ column.key === 'unused' ? unusedScenes.length : laneCards[column.key].length }}</span>
          </div>
          <p>{{ column.description }}</p>
        </header>

        <label v-if="column.key === 'unused'" class="scene-search">
          <Search :size="13" aria-hidden="true" />
          <input v-model="search" type="search" placeholder="Find unused scenes..." aria-label="Find unused scenes" />
        </label>

        <div class="column-cards">
          <article
            v-for="(card, index) in laneCards[column.key]"
            :key="card.blockId ?? card.slug"
            class="planning-card"
            :class="{
              'card-dragging': draggedSlug === card.slug,
              'card-drop-before': column.key !== 'unused' && dropTarget?.lane === column.key && dropTarget.beforeBlockId === card.blockId,
            }"
            :style="{ borderLeftColor: SCENE_TYPE_COLORS[card.sceneType] ?? 'var(--border-hover)' }"
            :draggable="!saving"
            @dragstart="startDrag(card.slug, $event)"
            @dragend="endDrag"
            @dragover.stop="dragOver(column.key, $event, card.blockId)"
            @drop.stop.prevent="dropScene(column.key, card.blockId)"
          >
            <div class="card-meta">
              <span v-if="column.key === 'scene'" class="run-position" :aria-label="`Run position ${index + 1}`">{{ index + 1 }}</span>
              <span class="scene-type" :style="{ color: SCENE_TYPE_COLORS[card.sceneType] }">{{ card.sceneType || 'Scene' }}</span>
              <GripVertical :size="13" class="drag-grip" aria-hidden="true" />
              <div v-if="column.key !== 'unused' && laneCards[column.key].length > 1" class="order-actions" @dragstart.stop.prevent>
                <button type="button" :disabled="saving || index === 0" :aria-label="`Move ${card.name} up`" @click="moveUp(column.key, index)">
                  <ChevronUp :size="13" />
                </button>
                <button type="button" :disabled="saving || index === laneCards[column.key].length - 1" :aria-label="`Move ${card.name} down`" @click="moveDown(column.key, index)">
                  <ChevronDown :size="13" />
                </button>
              </div>
            </div>
            <button
              type="button"
              class="scene-name-link"
              :data-scene-slug="card.slug"
              aria-keyshortcuts="ArrowLeft ArrowRight"
              title="Preview scene. Use left/right arrow keys to move between columns."
              @click.stop="openSlideOver('scene', card.slug)"
              @keydown.left.prevent="moveAdjacent(card.slug, column.key, -1)"
              @keydown.right.prevent="moveAdjacent(card.slug, column.key, 1)"
            >
              {{ card.name }}
            </button>
            <p v-if="card.hook" class="scene-hook">{{ card.hook }}</p>

          </article>

          <p v-if="laneCards[column.key].length === 0" class="column-empty">
            {{ column.key === 'unused' && search.trim() ? 'No unused scenes match your search.' : column.empty }}
          </p>
        </div>
      </section>
    </div>

    <details v-if="existingNotes.length" class="existing-notes">
      <summary>Existing flow notes <span>{{ existingNotes.length }}</span></summary>
      <p class="notes-hint">Preserved in the run flow. Note editing is no longer available in prep.</p>
      <p v-for="note in existingNotes" :key="note.id" class="preserved-note">{{ note.content || 'Empty note' }}</p>
    </details>
  </div>
</template>

<style scoped>
.scene-planning { min-width: 0; }
.board-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.board-toolbar p, .board-loading { color: var(--text-secondary); font-size: 12px; }
.save-status { color: var(--accent); font-size: 11px; white-space: nowrap; }
.board-error { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; margin-bottom: 12px; background: var(--red-bg); border: 1px solid var(--red); border-radius: var(--radius-md); color: var(--red); font-size: 12px; }
.board-error button { flex-shrink: 0; padding: 4px 8px; font-size: 11px; }
.scene-board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; align-items: start; }
.board-column { min-width: 0; min-height: 280px; padding: 12px; border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--bg-secondary); transition: border-color var(--transition-fast); }
.column-scene { border-top: 2px solid var(--accent); }
.column-backup { border-top: 2px solid var(--blue); }
.column-unused { border-top: 2px solid var(--border-hover); }
.column-drop { border-color: var(--accent); background: var(--accent-bg); }
.column-heading { display: flex; align-items: center; gap: 8px; }
.column-heading h3 { font-family: var(--font-display); font-weight: 400; font-size: 18px; color: var(--text-primary); }
.column-scene h3 { color: var(--accent); }
.column-backup h3 { color: var(--blue); }
.column-count { padding: 1px 6px; border-radius: var(--radius-sm); background: var(--bg-tertiary); color: var(--text-secondary); font-size: 10px; }
.column-header > p { color: var(--text-secondary); font-size: 10px; margin-top: 3px; }
.scene-search { display: flex; align-items: center; gap: 6px; margin-top: 12px; padding: 0 8px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-primary); color: var(--text-secondary); }
.scene-search input { width: 100%; min-width: 0; padding: 7px 0; font-size: 11px; border: none; background: transparent; }
.column-cards { display: flex; flex-direction: column; gap: 10px; min-height: 170px; padding-top: 12px; }
.planning-card { position: relative; padding: 12px; border: 1px solid var(--border); border-left: 3px solid; border-radius: var(--radius-md); background: var(--bg-primary); cursor: grab; }
.planning-card:hover { border-top-color: var(--border-hover); border-right-color: var(--border-hover); border-bottom-color: var(--border-hover); }
.card-dragging { opacity: 0.4; }
.card-drop-before::before { content: ''; position: absolute; top: -7px; left: -3px; right: 0; height: 2px; background: var(--accent); }
.card-meta { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
.run-position { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; border: 1px solid var(--accent-border); border-radius: var(--radius-sm); color: var(--accent); font-size: 10px; font-variant-numeric: tabular-nums; }
.scene-type { font-size: 9px; text-transform: uppercase; letter-spacing: 0.8px; color: var(--text-secondary); }
.drag-grip { margin-left: auto; color: var(--text-muted); flex-shrink: 0; }
.scene-name-link { display: block; padding: 0; background: none; border: none; text-align: left; font-family: var(--font-display); font-size: 15px; line-height: 1.35; color: var(--text-primary); overflow-wrap: anywhere; cursor: pointer; }
.scene-name-link:hover { color: var(--accent); }
.scene-hook { margin-top: 6px; font-size: 11px; line-height: 1.5; color: var(--text-secondary); overflow-wrap: anywhere; }
.order-actions { display: flex; gap: 2px; }
.order-actions button { display: inline-flex; align-items: center; justify-content: center; padding: 3px; background: none; border: none; color: var(--text-secondary); }
.order-actions button:hover:not(:disabled) { color: var(--accent); background: var(--accent-bg); }
button:disabled { opacity: 0.4; cursor: not-allowed; }
button:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.column-empty { padding: 18px 4px; color: var(--text-secondary); font-size: 11px; line-height: 1.6; }
.existing-notes { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--border); }
.existing-notes summary { color: var(--text-secondary); font-size: 12px; cursor: pointer; }
.existing-notes summary span { color: var(--text-muted); margin-left: 5px; }
.notes-hint { color: var(--text-secondary); font-size: 11px; margin-top: 8px; }
.preserved-note { margin-top: 8px; padding: 10px 12px; border-left: 2px solid var(--border-hover); background: var(--bg-secondary); color: var(--text-secondary); font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
@media (max-width: 1050px) {
  .scene-board { gap: 8px; }
  .board-column { padding: 8px; }
  .planning-card { padding: 9px; }
}
@media (max-width: 760px) {
  .scene-board { grid-template-columns: 1fr; }
  .board-column { min-height: 180px; padding: 12px; }
  .column-cards { min-height: 90px; }
  .board-toolbar { align-items: flex-start; }
}
@media (prefers-reduced-motion: reduce) {
  .board-column { transition: none; }
}
</style>
