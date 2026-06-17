<script setup lang="ts">
import { MoreHorizontal, Check } from '@lucide/vue'

const props = defineProps<{
  scene: { data: Record<string, unknown>; body: string; slug: string }
  role: 'target' | 'backup'
  annotation?: string | null
  threads?: Array<{ id: number; description: string }>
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

// Scene type -> color
const SCENE_TYPE_COLORS: Record<string, string> = {
  roleplay: '#2ab5a0',
  social: '#2ab5a0',
  combat: '#e05252',
  exploration: '#e0a030',
  puzzle: '#9b6dcf',
  travel: '#4a9ade',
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

// Truncated body excerpt
const bodyExcerpt = computed(() => {
  const b = props.scene.body?.trim() ?? ''
  return b.length > 140 ? b.slice(0, 140) + '...' : b
})
</script>

<template>
  <div
    class="scene-card"
    :class="{ backup: role === 'backup' }"
    :style="{ borderLeftColor: leftBorderColor }"
    @click="handleCardClick"
  >
    <!-- Header row -->
    <div class="card-header">
      <div class="card-header-left">
        <span v-if="sceneType" class="type-badge" :style="{ color: typeColor, background: typeColor + '22' }">
          {{ sceneType }}
        </span>
        <span class="role-pill" :class="role">{{ role }}</span>
      </div>
      <div ref="menuRef" class="card-header-right" @click.stop>
        <button class="menu-btn" :class="{ active: menuOpen }" @click="toggleMenu">
          <MoreHorizontal :size="15" />
        </button>
        <Transition name="fade">
          <div v-if="menuOpen" class="menu-dropdown">
            <button class="menu-item" @click.stop="switchRole">
              Move to {{ role === 'target' ? 'Backup' : 'Target' }}
            </button>
            <button class="menu-item" @click.stop="startEditAnnotation">Edit annotation</button>
            <button class="menu-item danger" @click.stop="handleRemove">Remove from session</button>
          </div>
        </Transition>
      </div>
    </div>

    <!-- Name + hook -->
    <div class="card-name">{{ sceneName }}</div>
    <div v-if="sceneHook" class="card-hook">{{ sceneHook }}</div>

    <!-- Body excerpt -->
    <div v-if="bodyExcerpt" class="card-body">{{ bodyExcerpt }}</div>

    <!-- Linked entities -->
    <div v-if="linkedEntities.length" class="entity-chips">
      <span v-for="ent in linkedEntities" :key="ent" class="entity-chip">{{ ent }}</span>
    </div>

    <!-- Thread badges -->
    <div v-if="threads && threads.length" class="thread-badges">
      <span v-for="t in threads" :key="t.id" class="thread-badge">{{ t.description }}</span>
    </div>

    <!-- Annotation section -->
    <div class="annotation-section" @click.stop>
      <div v-if="editingAnnotation" class="annotation-edit">
        <textarea
          ref="annotationInput"
          v-model="annotationDraft"
          class="annotation-textarea"
          placeholder="Add a note for this session..."
          rows="2"
          @keydown.enter.ctrl="saveAnnotation"
          @keydown.escape="cancelAnnotation"
        />
        <div class="annotation-actions">
          <button class="anno-save" @click="saveAnnotation"><Check :size="12" /> Save</button>
          <button class="anno-cancel" @click="cancelAnnotation">Cancel</button>
        </div>
      </div>
      <div v-else-if="annotation" class="annotation-display" @click="startEditAnnotation">
        <span class="annotation-label">Note:</span> {{ annotation }}
      </div>
      <button v-else class="add-annotation-btn" @click="startEditAnnotation">+ Add note</button>
    </div>
  </div>
</template>

<style scoped>
.scene-card {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-left: 3px solid var(--accent);
  border-radius: var(--radius-lg);
  padding: 14px 16px;
  cursor: pointer;
  position: relative;
  transition: transform var(--transition-fast), box-shadow var(--transition-fast), background var(--transition-fast);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.scene-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  background: var(--bg-hover, #1e1e1e);
}
.scene-card.backup {
  opacity: 0.8;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.card-header-left { display: flex; align-items: center; gap: 6px; }
.card-header-right { position: relative; }

.type-badge {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  padding: 2px 7px;
  border-radius: 4px;
}
.role-pill {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  padding: 2px 7px;
  border-radius: 4px;
}
.role-pill.target { background: var(--accent-bg); color: var(--accent); border: 1px solid var(--accent-border); }
.role-pill.backup { background: var(--bg-tertiary); color: var(--text-muted); border: 1px solid var(--border); }

.card-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
}
.card-hook {
  font-size: 12px;
  color: var(--text-muted);
  font-style: italic;
}
.card-body {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.entity-chips { display: flex; gap: 5px; flex-wrap: wrap; }
.entity-chip {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 10px;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
}

.thread-badges { display: flex; gap: 5px; flex-wrap: wrap; }
.thread-badge {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 10px;
  background: #1f1a2a;
  color: #c084cf;
  border: 1px solid #3d2a4a;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px 5px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  transition: color var(--transition-fast), background var(--transition-fast);
}
.menu-btn:hover, .menu-btn.active { color: var(--text-primary); background: var(--bg-tertiary); }

.menu-dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + 4px);
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: 0 6px 20px rgba(0,0,0,0.4);
  z-index: 100;
  min-width: 170px;
  overflow: hidden;
}
.menu-item {
  display: block;
  width: 100%;
  text-align: left;
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 13px;
  padding: 9px 14px;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}
.menu-item:hover { background: var(--bg-tertiary); color: var(--text-primary); }
.menu-item.danger:hover { color: #e05252; }

.annotation-section {
  border-top: 1px solid var(--border);
  padding-top: 8px;
  margin-top: 2px;
}
.annotation-display {
  font-size: 12px;
  color: var(--text-secondary);
  cursor: text;
  line-height: 1.5;
}
.annotation-label { color: var(--text-muted); font-weight: 600; text-transform: uppercase; font-size: 10px; letter-spacing: 0.3px; }
.add-annotation-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
  padding: 0;
  transition: color var(--transition-fast);
}
.add-annotation-btn:hover { color: var(--accent); }

.annotation-edit { display: flex; flex-direction: column; gap: 6px; }
.annotation-textarea {
  width: 100%;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12px;
  padding: 6px 8px;
  resize: none;
  font-family: inherit;
  line-height: 1.5;
  outline: none;
  box-sizing: border-box;
}
.annotation-textarea:focus { border-color: var(--accent); }
.annotation-actions { display: flex; gap: 6px; }
.anno-save {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 11px;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: border-color var(--transition-fast);
}
.anno-save:hover { border-color: var(--accent); }
.anno-cancel {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 11px;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: border-color var(--transition-fast), color var(--transition-fast);
}
.anno-cancel:hover { border-color: var(--text-muted); color: var(--text-primary); }

.fade-enter-active, .fade-leave-active { transition: opacity 0.1s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
