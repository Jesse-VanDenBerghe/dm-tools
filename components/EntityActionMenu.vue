<script setup lang="ts">
import { ENTITY_TYPE_ICONS } from '~/types/entities'

const ENTITY_ACTIONS: Record<string, string[]> = {
  npc: ['Introduced', 'Gave Quest', 'Betrayed', 'Allied', 'Killed', 'Down (0 HP)'],
  location: ['Visited', 'Explored', 'Departed'],
  item: ['Given', 'Found', 'Lost', 'Kept', 'Destroyed'],
  lore: ['Revealed', 'Mentioned'],
  faction: ['Encountered', 'Allied', 'Opposed'],
  adversary: ['Encountered', 'Defeated', 'Escaped'],
  environment: ['Entered', 'Triggered', 'Resolved'],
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
      class="ui-pill entity-btn"
      :style="{ color: entityColor, borderColor: entityColor }"
      @click="toggle"
    >
      <component :is="icon" :size="12" v-if="icon" />
      {{ entity.name }}
    </button>

    <Transition name="fade">
      <div v-if="open" class="ui-menu action-dropdown" @click.stop>
        <template v-if="selectedAction">
          <div class="action-confirm">
            <div class="ui-label ui-label-accent action-confirm-label">{{ entity.name }}: {{ selectedAction }}</div>
            <input
              v-model="detailText"
              class="ui-underline-input action-detail-input"
              placeholder="Add detail (optional)..."
              @keydown.enter="confirmAction"
              @keydown.escape="selectedAction = null"
            />
            <div class="action-confirm-btns">
              <button class="ui-text-btn cancel-btn" @click="selectedAction = null">Back</button>
              <button class="ui-btn-outline confirm-btn" @click="confirmAction">Log</button>
            </div>
          </div>
        </template>
        <template v-else-if="showOther">
          <div class="action-confirm">
            <input
              v-model="otherText"
              class="ui-underline-input action-detail-input"
              placeholder="What happened?"
              autofocus
              @keydown.enter="confirmOther"
              @keydown.escape="showOther = false"
            />
            <div class="action-confirm-btns">
              <button class="ui-text-btn cancel-btn" @click="showOther = false">Back</button>
              <button class="ui-btn-outline confirm-btn" @click="confirmOther">Log</button>
            </div>
          </div>
        </template>
        <template v-else>
          <button
            v-for="action in actions"
            :key="action"
            class="ui-menu-item action-item"
            @click="selectAction(action)"
          >
            {{ action }}
          </button>
          <button class="ui-menu-item action-item action-other" @click="showOther = true">Other...</button>
        </template>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.entity-action-menu { position: relative; display: inline-block; }
.entity-btn:hover { background: var(--bg-hover); }
.action-dropdown { top: calc(100% + 4px); left: 0; }
.action-other { color: var(--text-muted); font-style: italic; }
.action-confirm { padding: 10px 14px 12px; display: flex; flex-direction: column; gap: 10px; }
.action-confirm-btns { display: flex; align-items: center; justify-content: flex-end; gap: 14px; }
.confirm-btn { padding: 3px 12px; font-size: 12px; }
.cancel-btn { font-size: 12px; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.1s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
