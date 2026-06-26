<script setup lang="ts">
import { Search, X } from '@lucide/vue'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  select: [entity: { entityType: string; entitySlug: string; name: string }]
  close: []
}>()

const api = useApi()
const search = ref('')
const results = ref<Array<{ type: string; slug: string; name: string }>>([])
const loading = ref(false)

let debounceTimer: ReturnType<typeof setTimeout> | null = null

async function doSearch(query: string) {
  if (!query.trim()) {
    results.value = []
    return
  }
  loading.value = true
  try {
    const entities = await api.get<Array<{ slug: string; entityType: string; data: { name?: string } }>>(
      `/api/vault/search?q=${encodeURIComponent(query)}`
    )
    results.value = entities.map((e) => ({
      type: e.entityType,
      slug: e.slug,
      name: (e.data?.name ?? e.slug) as string,
    }))
  } finally {
    loading.value = false
  }
}

watch(search, (val) => {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => doSearch(val), 200)
})

const inputRef = ref<HTMLInputElement>()
watch(
  () => props.visible,
  (v) => {
    if (v) {
      search.value = ''
      results.value = []
      nextTick(() => inputRef.value?.focus())
    }
  }
)

function handleSelect(r: { type: string; slug: string; name: string }) {
  emit('select', { entityType: r.type, entitySlug: r.slug, name: r.name })
}
</script>

<template>
  <div v-if="visible" class="picker-backdrop" @click.self="emit('close')">
    <div class="picker-popover">
      <div class="picker-header">
        <Search :size="12" class="picker-search-icon" />
        <input
          ref="inputRef"
          v-model="search"
          class="picker-input"
          placeholder="Search entities..."
        />
        <button class="picker-close" @click="emit('close')"><X :size="12" /></button>
      </div>
      <div class="picker-results">
        <div v-if="loading" class="picker-empty">Searching...</div>
        <div v-else-if="search && !results.length" class="picker-empty">No matches</div>
        <div v-else-if="!search" class="picker-empty">Type to search entities</div>
        <button
          v-for="r in results"
          :key="`${r.type}-${r.slug}`"
          class="picker-result"
          @click="handleSelect(r)"
        >
          <span class="picker-type-dot" :class="r.type" />
          <span class="picker-name">{{ r.name }}</span>
          <span class="picker-type-label">{{ r.type }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.picker-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.3);
}

.picker-popover {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  width: 320px;
  max-height: 400px;
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow-lg);
}

.picker-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border);
}

.picker-search-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}

.picker-input {
  flex: 1;
  background: none;
  border: none;
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
}

.picker-close {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 2px;
}

.picker-results {
  overflow-y: auto;
  max-height: 320px;
}

.picker-empty {
  padding: 20px;
  text-align: center;
  color: var(--text-muted);
  font-size: 12px;
}

.picker-result {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  width: 100%;
  background: none;
  border: none;
  cursor: pointer;
  text-align: left;
  color: var(--text-primary);
  font-size: 12px;
  transition: background var(--transition-fast);
}

.picker-result:hover {
  background: var(--bg-hover);
}

.picker-type-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.picker-type-dot.npc { background: var(--entity-npc); }
.picker-type-dot.location { background: var(--entity-location); }
.picker-type-dot.faction { background: var(--entity-faction); }
.picker-type-dot.item { background: var(--entity-item); }
.picker-type-dot.lore { background: var(--entity-lore); }
.picker-type-dot.scene { background: var(--entity-scene); }
.picker-type-dot.pc { background: var(--entity-pc); }

.picker-name {
  flex: 1;
}

.picker-type-label {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-muted);
}
</style>
