<script setup lang="ts">
import { MoreHorizontal, Check, Users, MapPin, Shield, Sword, ScrollText, Clapperboard } from '@lucide/vue'
import type { FunctionalComponent } from 'vue'
import { SCENE_TYPE_COLORS } from '~/types/entities'

const ENTITY_TYPE_ICONS: Record<string, FunctionalComponent> = {
  npc: Users,
  location: MapPin,
  faction: Shield,
  item: Sword,
  lore: ScrollText,
  scene: Clapperboard,
}

const props = defineProps<{
  scene: { data: Record<string, unknown>; body: string; slug: string }
  role: 'target' | 'backup'
  annotation?: string | null
  threads?: Array<{ id: number; title: string }>
  entityTypeMap?: Record<string, string>
}>()

const emit = defineEmits<{
  click: []
  'update:role': [role: string]
  'update:annotation': [annotation: string]
  remove: []
}>()

const { open: openSlideOver } = useSlideOver()

const menuOpen = ref(false)
const editingAnnotation = ref(false)
const annotationDraft = ref(props.annotation ?? '')
const annotationInput = ref<HTMLTextAreaElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)

watch(() => props.annotation, (v) => {
  annotationDraft.value = v ?? ''
})

function handleCardClick() {
  openSlideOver('scene', props.scene.slug)
  emit('click')
}

function toggleMenu(e: MouseEvent) {
  e.stopPropagation()
  menuOpen.value = !menuOpen.value
}

function closeMenu() {
  menuOpen.value = false
}

function onDocumentClick(e: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(e.target as Node)) {
    closeMenu()
  }
}

watch(menuOpen, (open) => {
  if (open) {
    document.addEventListener('click', onDocumentClick)
  } else {
    document.removeEventListener('click', onDocumentClick)
  }
})

onUnmounted(() => {
  document.removeEventListener('click', onDocumentClick)
})

function switchRole() {
  emit('update:role', props.role === 'target' ? 'backup' : 'target')
  closeMenu()
}

function startEditAnnotation() {
  editingAnnotation.value = true
  annotationDraft.value = props.annotation ?? ''
  closeMenu()
  nextTick(() => annotationInput.value?.focus())
}

function saveAnnotation() {
  emit('update:annotation', annotationDraft.value)
  editingAnnotation.value = false
}

function cancelAnnotation() {
  annotationDraft.value = props.annotation ?? ''
  editingAnnotation.value = false
}

function handleRemove() {
  emit('remove')
  closeMenu()
}


const sceneName = computed(() => String(props.scene.data.name ?? props.scene.slug))
const sceneType = computed(() => String(props.scene.data.sceneType ?? ''))
const sceneHook = computed(() => String(props.scene.data.hook ?? ''))
const typeColor = computed(() => SCENE_TYPE_COLORS[sceneType.value] ?? 'var(--text-muted)')

const leftBorderColor = computed(() =>
  props.role === 'backup' ? 'var(--border)' : typeColor.value,
)

const linkedEntities = computed(() => {
  const body = props.scene.body ?? ''
  const matches = body.match(/\[\[([^\]]+)\]\]/g)
  if (!matches) return []
  const unique = new Set(matches.map(m => m.replace(/^\[\[|\]\]$/g, '')))
  return [...unique]
})

const groupedEntities = computed(() => {
  if (!linkedEntities.value.length || !props.entityTypeMap) return []
  const groups: Record<string, string[]> = {}
  for (const name of linkedEntities.value) {
    const type = props.entityTypeMap[name] ?? 'unknown'
    if (!groups[type]) groups[type] = []
    groups[type].push(name)
  }
  const order = ['npc', 'location', 'faction', 'item', 'lore', 'scene']
  return order
    .filter(t => groups[t])
    .map(t => ({ type: t, icon: ENTITY_TYPE_ICONS[t], entities: groups[t] }))
})

function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .replace(/\n{2,}/g, ' ')
    .replace(/\n/g, ' ')
    .trim()
}

const bodyExcerpt = computed(() => {
  const b = stripMarkdown(props.scene.body ?? '')
  return b.length > 300 ? b.slice(0, 300) + '...' : b
})
</script>

<template>
  <div
    class="scene-card ui-divider"
    :class="{ backup: role === 'backup' }"
    :style="{ '--scene-rule': leftBorderColor }"
    @click="handleCardClick"
  >
    <!-- Header row -->
    <div class="card-header">
      <div class="card-meta">
        <span v-if="sceneType" class="ui-label type-label" :style="{ color: typeColor }">{{ sceneType }}</span>
      </div>
      <div ref="menuRef" class="card-header-right" @click.stop>
        <button class="menu-btn" :class="{ active: menuOpen }" aria-label="Scene actions" @click="toggleMenu">
          <MoreHorizontal :size="15" />
        </button>
        <Transition name="fade">
          <div v-if="menuOpen" class="ui-menu menu-dropdown">
            <button class="ui-menu-item menu-item" @click.stop="switchRole">
              Move to {{ role === 'target' ? 'Backup' : 'Target' }}
            </button>
            <button class="ui-menu-item menu-item" @click.stop="startEditAnnotation">Edit annotation</button>
            <button class="ui-menu-item menu-item danger" @click.stop="handleRemove">Remove from session</button>
          </div>
        </Transition>
      </div>
    </div>

    <!-- Name + hook -->
    <div class="card-name">{{ sceneName }}</div>
    <div v-if="sceneHook" class="card-hook">{{ sceneHook }}</div>

    <!-- Body excerpt -->
    <div v-if="bodyExcerpt" class="card-body">{{ bodyExcerpt }}</div>

    <div v-if="groupedEntities.length" class="entity-footer">
      <div v-for="group in groupedEntities" :key="group.type" class="entity-group">
        <component :is="group.icon" :size="11" class="entity-group-icon" />
        <span v-for="(ent, i) in group.entities" :key="ent">
          <span v-if="i > 0" class="entity-sep">, </span>
          <span class="entity-ref">{{ ent }}</span>
        </span>
      </div>
    </div>

    <!-- Thread references -->
    <div v-if="threads && threads.length" class="thread-refs">
      <template v-for="(t, i) in threads" :key="t.id">
        <span v-if="i > 0" class="entity-sep">, </span>
        <span class="thread-ref">{{ t.title }}</span>
      </template>
    </div>

    <!-- Annotation section -->
    <div class="annotation-section" @click.stop>
      <div v-if="editingAnnotation" class="annotation-edit">
        <textarea
          ref="annotationInput"
          v-model="annotationDraft"
          class="ui-writing annotation-textarea"
          placeholder="Add a note for this session..."
          rows="2"
          @keydown.enter.ctrl="saveAnnotation"
          @keydown.escape="cancelAnnotation"
        />
        <div class="annotation-actions">
          <button class="ui-btn-outline anno-save" @click="saveAnnotation"><Check :size="12" /> Save</button>
          <button class="ui-text-btn anno-cancel" @click="cancelAnnotation">Cancel</button>
        </div>
      </div>
      <div v-else-if="annotation" class="annotation-display" @click="startEditAnnotation">
        <span class="ui-label annotation-label">Note</span> {{ annotation }}
      </div>
      <button v-else class="ui-text-btn add-annotation-btn" @click="startEditAnnotation">+ Add note</button>
    </div>
  </div>
</template>

<style scoped>
/* open row: hairline below, a thin rule in the scene-type colour on the left; backups sit dimmer */
.scene-card {
  position: relative; display: flex; flex-direction: column; gap: 6px; cursor: pointer;
  padding: 14px 8px 14px 14px; box-shadow: inset 2px 0 0 var(--scene-rule, var(--accent));
  transition: background var(--transition-fast);
}
.scene-card:hover { background: var(--accent-bg); }
.scene-card.backup { opacity: 0.75; }
.scene-card.backup:hover { opacity: 1; }

.card-header { display: flex; justify-content: space-between; align-items: center; }
.card-meta { display: flex; align-items: center; gap: 6px; }
.card-header-right { position: relative; }

.card-name { font-family: var(--font-display); font-size: 17px; font-weight: 400; line-height: 1.3; color: var(--text-primary); }
.card-hook { font-size: 12px; color: var(--text-muted); font-style: italic; }
.card-body { font-size: 13px; line-height: 1.6; color: var(--text-secondary); }

.entity-footer { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 2px; font-size: 11px; color: var(--text-muted); }
.entity-group { display: inline-flex; align-items: center; gap: 4px; }
.entity-group-icon { opacity: 0.7; flex-shrink: 0; }
.entity-ref { color: var(--text-secondary); }
.entity-sep { color: var(--text-muted); }

.thread-refs { font-size: 11px; color: var(--text-muted); }
.thread-ref { color: var(--purple); }

.menu-btn { display: inline-flex; align-items: center; padding: 0; background: none; border: none; color: var(--text-muted); cursor: pointer; transition: color var(--transition-fast); }
.menu-btn:hover, .menu-btn.active { color: var(--accent); }

.menu-dropdown { right: 0; top: calc(100% + 4px); }
.menu-item.danger:hover { color: var(--red); }

.annotation-section { margin-top: 2px; }
.annotation-display { font-size: 12px; line-height: 1.5; color: var(--text-secondary); cursor: text; }
.annotation-label { margin-right: 4px; }
.add-annotation-btn { font-size: 12px; }
.add-annotation-btn:hover { color: var(--accent); }

.annotation-edit { display: flex; flex-direction: column; gap: 8px; }
.annotation-textarea { min-height: 60px; font-size: 14px; resize: none; }
.annotation-actions { display: flex; align-items: center; gap: 14px; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.1s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
