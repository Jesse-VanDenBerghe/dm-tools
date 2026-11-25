<script setup lang="ts">
import { Search } from '@lucide/vue'
import type { EntitySearchResult } from '~/types/entities'

const props = withDefaults(defineProps<{
  entityTypes?: string[]
  excludedSlugs?: string[]
  excludedStatuses?: string[]
  placeholder?: string
  browseOnEmpty?: boolean
  autofocus?: boolean
  selectionHint?: string
  filter?: (entity: EntitySearchResult) => boolean
}>(), {
  entityTypes: () => [],
  excludedSlugs: () => [],
  excludedStatuses: () => [],
  placeholder: 'Search entities…',
  browseOnEmpty: true,
  autofocus: true,
  selectionHint: 'open',
})

const emit = defineEmits<{
  select: [entity: EntitySearchResult]
  close: []
}>()

defineSlots<{
  actions?: (props: { entity: EntitySearchResult }) => unknown
}>()

const api = useApi()
const inputRef = ref<HTMLInputElement | null>(null)
const resultsRef = ref<HTMLElement | null>(null)
const query = ref('')
const source = ref<EntitySearchResult[]>([])
const loading = ref(false)
const error = ref('')
const activeIndex = ref(0)
const listboxId = useId()
let debounce: ReturnType<typeof setTimeout> | null = null
let requestId = 0

const results = computed(() => source.value.filter((entity) => {
  if (props.entityTypes.length && !props.entityTypes.includes(entity.entityType)) return false
  if (props.excludedSlugs.includes(entity.slug)) return false
  if (props.filter && !props.filter(entity)) return false
  const status = String(entity.data.status ?? '')
  return !props.excludedStatuses.includes(status)
}))

function detail(entity: EntitySearchResult): string {
  return String(
    entity.data.hook
    ?? entity.data.role
    ?? entity.data.sceneType
    ?? entity.data.environmentType
    ?? entity.data.type
    ?? entity.data.class
    ?? '',
  )
}

async function load() {
  const id = ++requestId
  const trimmed = query.value.trim()
  if (!trimmed && !props.browseOnEmpty) {
    source.value = []
    activeIndex.value = 0
    return
  }
  loading.value = true
  error.value = ''
  try {
    const path = trimmed
      ? `/api/vault/search?q=${encodeURIComponent(trimmed)}`
      : '/api/vault/entities'
    const response = await api.get<EntitySearchResult[]>(path)
    if (id === requestId) {
      source.value = response
      activeIndex.value = 0
    }
  } catch (cause) {
    if (id === requestId) {
      source.value = []
      error.value = cause instanceof Error ? cause.message : 'Entity search failed'
    }
  } finally {
    if (id === requestId) loading.value = false
  }
}

function select(entity = results.value[activeIndex.value]) {
  if (entity) emit('select', entity)
}

function move(delta: number) {
  if (!results.value.length) return
  activeIndex.value = (activeIndex.value + delta + results.value.length) % results.value.length
  nextTick(() => {
    resultsRef.value
      ?.querySelector<HTMLElement>(`[data-result-index="${activeIndex.value}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  })
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    select()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
}

watch(query, () => {
  if (debounce) clearTimeout(debounce)
  debounce = setTimeout(load, 160)
})

watch(() => [props.entityTypes, props.excludedSlugs, props.excludedStatuses], load, { deep: true })

onMounted(async () => {
  await load()
  if (props.autofocus) nextTick(() => inputRef.value?.focus())
})

onUnmounted(() => {
  if (debounce) clearTimeout(debounce)
})
</script>

<template>
  <div class="entity-search">
    <div class="search-field">
      <Search :size="14" />
      <input
        ref="inputRef"
        v-model="query"
        role="combobox"
        :aria-expanded="results.length > 0"
        :aria-controls="listboxId"
        :aria-activedescendant="results[activeIndex] ? `${listboxId}-result-${activeIndex}` : undefined"
        :placeholder="placeholder"
        @keydown="onKeydown"
      />
      <span class="key-hint">↑↓ select · Enter {{ selectionHint }}</span>
    </div>

    <div :id="listboxId" ref="resultsRef" class="search-results" role="listbox">
      <div v-if="loading" class="search-state">Searching…</div>
      <div v-else-if="error" class="search-state error">{{ error }}</div>
      <div v-else-if="!results.length" class="search-state">
        {{ query.trim() ? 'No matching entities.' : browseOnEmpty ? 'No entities available.' : 'Type to search entities.' }}
      </div>
      <div
        v-for="(entity, index) in results"
        v-else
        :id="`${listboxId}-result-${index}`"
        :key="`${entity.entityType}-${entity.slug}`"
        :data-result-index="index"
        class="search-result"
        :class="{ active: index === activeIndex }"
        role="option"
        :aria-selected="index === activeIndex"
        tabindex="-1"
        @mouseenter="activeIndex = index"
        @focus="activeIndex = index"
        @keydown.enter.prevent="select(entity)"
        @click="select(entity)"
      >
        <span class="result-type" :class="entity.entityType">{{ entity.entityType }}</span>
        <span class="result-copy">
          <strong>{{ entity.data.name ?? entity.slug }}</strong>
          <span v-if="detail(entity)">{{ detail(entity) }}</span>
        </span>
        <span class="result-actions" @click.stop>
          <slot name="actions" :entity="entity" />
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.entity-search { display: flex; flex-direction: column; min-height: 0; width: 100%; }
.search-field {
  display: flex; align-items: center; gap: 9px; padding: 11px 13px;
  border-bottom: 1px solid var(--border); color: var(--accent); flex-shrink: 0;
}
.search-field input {
  min-width: 0; flex: 1; padding: 0; border: none; background: none;
  color: var(--text-primary); font-size: 13px; box-shadow: none;
}
.search-field input:focus { border: none; box-shadow: none; }
.key-hint { color: var(--text-muted); font-size: 8px; white-space: nowrap; }
.search-results { min-height: 0; overflow-y: auto; padding: 6px; }
.search-state { padding: 28px 16px; color: var(--text-muted); font-size: 11px; text-align: center; }
.search-state.error { color: var(--red); }
.search-result {
  width: 100%; display: grid; grid-template-columns: 70px minmax(0, 1fr) auto;
  gap: 10px; align-items: center; padding: 8px 10px;
  border: none; border-radius: var(--radius-sm); background: none; color: var(--text-primary); text-align: left; cursor: pointer;
}
.search-result:hover, .search-result.active { background: var(--bg-hover); }
.result-type {
  color: var(--accent); font-size: 8px; font-weight: 600;
  text-transform: uppercase; letter-spacing: .8px;
}
.result-type.npc { color: var(--entity-npc); }
.result-type.location { color: var(--entity-location); }
.result-type.faction { color: var(--entity-faction); }
.result-type.item { color: var(--entity-item); }
.result-type.lore { color: var(--entity-lore); }
.result-type.scene { color: var(--entity-scene); }
.result-type.adversary { color: var(--entity-adversary); }
.result-type.environment { color: var(--entity-environment); }
.result-type.pc { color: var(--entity-pc); }
.result-copy { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.result-copy strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--font-display); font-size: 14px; font-weight: 400; }
.result-copy > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-muted); font-size: 9px; }
.result-actions:empty { display: none; }
@media (max-width: 560px) {
  .key-hint { display: none; }
  .search-result { grid-template-columns: 54px minmax(0, 1fr) auto; }
}
</style>
