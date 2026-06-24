<script setup lang="ts">
import { Users, MapPin, Shield, Sword, ScrollText } from '@lucide/vue'
import type { FunctionalComponent } from 'vue'

const ENTITY_TYPE_ICONS: Record<string, FunctionalComponent> = {
  npc: Users,
  location: MapPin,
  faction: Shield,
  item: Sword,
  lore: ScrollText,
}

const ENTITY_ACTIONS: Record<string, string[]> = {
  npc: ['Introduced', 'Gave Quest', 'Betrayed', 'Allied', 'Killed', 'Down (0 HP)'],
  location: ['Visited', 'Explored', 'Departed'],
  item: ['Given', 'Found', 'Lost', 'Kept', 'Destroyed'],
  lore: ['Revealed', 'Mentioned'],
  faction: ['Encountered', 'Allied', 'Opposed'],
}

const props = defineProps<{
  entity: { slug: string; type: string; name: string }
}>()

const emit = defineEmits<{
  action: [payload: { eventType: string; content: string; entityRef: string; entityType: string }]
}>()

const open = ref(false)
const showOther = ref(false)
const otherText = ref('')
const detailText = ref('')
const selectedAction = ref<string | null>(null)
const menuRef = ref<HTMLElement | null>(null)

const actions = computed(() => ENTITY_ACTIONS[props.entity.type] ?? [])
const icon = computed(() => ENTITY_TYPE_ICONS[props.entity.type])
const entityColor = computed(() => `var(--entity-${props.entity.type})`)

function toggle(e: MouseEvent) {
  e.stopPropagation()
  open.value = !open.value
  showOther.value = false
  selectedAction.value = null
  detailText.value = ''
  otherText.value = ''
}

function selectAction(action: string) {
  selectedAction.value = action
}

function confirmAction() {
  if (!selectedAction.value) return
  const detail = detailText.value.trim()
  const content = detail
    ? `${props.entity.name}: ${selectedAction.value} -- ${detail}`
    : `${props.entity.name}: ${selectedAction.value}`

  emit('action', {
    eventType: 'entity_action',
    content,
    entityRef: props.entity.slug,
    entityType: props.entity.type,
  })
  open.value = false
  selectedAction.value = null
  detailText.value = ''
}

function confirmOther() {
  const text = otherText.value.trim()
  if (!text) return
  emit('action', {
    eventType: 'entity_action',
    content: `${props.entity.name}: ${text}`,
    entityRef: props.entity.slug,
    entityType: props.entity.type,
  })
  open.value = false
  showOther.value = false
  otherText.value = ''
}

function onDocumentClick(e: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(e.target as Node)) {
    open.value = false
  }
}

watch(open, (isOpen) => {
  if (isOpen) document.addEventListener('click', onDocumentClick)
  else document.removeEventListener('click', onDocumentClick)
})

onUnmounted(() => document.removeEventListener('click', onDocumentClick))
</script>

<template>
  <div ref="menuRef" class="entity-action-menu">
    <button
      class="entity-btn"
      :style="{ color: entityColor, borderColor: entityColor }"
      @click="toggle"
    >
      <component :is="icon" :size="12" v-if="icon" />
      {{ entity.name }}
    </button>

    <Transition name="fade">
      <div v-if="open" class="action-dropdown" @click.stop>
        <template v-if="selectedAction">
          <div class="action-confirm">
            <div class="action-confirm-label">{{ entity.name }}: {{ selectedAction }}</div>
            <input
              v-model="detailText"
              class="action-detail-input"
              placeholder="Add detail (optional)..."
              @keydown.enter="confirmAction"
              @keydown.escape="selectedAction = null"
            />
            <div class="action-confirm-btns">
              <button class="confirm-btn" @click="confirmAction">Log</button>
              <button class="cancel-btn" @click="selectedAction = null">Back</button>
            </div>
          </div>
        </template>
        <template v-else-if="showOther">
          <div class="action-confirm">
            <input
              v-model="otherText"
              class="action-detail-input"
              placeholder="What happened?"
              autofocus
              @keydown.enter="confirmOther"
              @keydown.escape="showOther = false"
            />
            <div class="action-confirm-btns">
              <button class="confirm-btn" @click="confirmOther">Log</button>
              <button class="cancel-btn" @click="showOther = false">Back</button>
            </div>
          </div>
        </template>
        <template v-else>
          <button
            v-for="action in actions"
            :key="action"
            class="action-item"
            @click="selectAction(action)"
          >
            {{ action }}
          </button>
          <button class="action-item action-other" @click="showOther = true">Other...</button>
        </template>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.entity-action-menu { position: relative; display: inline-block; }

.entity-btn {
  background: none;
  border: 1px solid;
  border-radius: var(--radius-sm);
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: background var(--transition-fast), opacity var(--transition-fast);
}
.entity-btn:hover { background: var(--bg-tertiary); }

.action-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-overlay);
  z-index: 200;
  min-width: 180px;
  overflow: hidden;
}

.action-item {
  display: block;
  width: 100%;
  text-align: left;
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 13px;
  padding: 8px 14px;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}
.action-item:hover { background: var(--bg-tertiary); color: var(--text-primary); }
.action-other { color: var(--text-muted); font-style: italic; }

.action-confirm { padding: 10px; display: flex; flex-direction: column; gap: 8px; }
.action-confirm-label { font-size: 12px; color: var(--text-primary); font-weight: 500; }
.action-detail-input {
  width: 100%;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12px;
  padding: 6px 8px;
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
}
.action-detail-input:focus { border-color: var(--accent); }
.action-confirm-btns { display: flex; gap: 6px; }
.confirm-btn {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 11px;
  padding: 4px 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.confirm-btn:hover { border-color: var(--accent); }
.cancel-btn {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 11px;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.cancel-btn:hover { color: var(--text-primary); border-color: var(--text-muted); }

.fade-enter-active, .fade-leave-active { transition: opacity 0.1s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
