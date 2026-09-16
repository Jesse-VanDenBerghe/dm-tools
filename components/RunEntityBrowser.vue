<script setup lang="ts">
import { Search, X, Pin } from '@lucide/vue'

const props = defineProps<{ visible: boolean }>()
const emit = defineEmits<{
  close: []
  open: [type: string, slug: string]
  pin: [entity: { type: string; slug: string; name: string }]
}>()

const api = useApi()
const query = ref('')
const entities = ref<Array<{ slug: string; entityType: string; data: Record<string, unknown> }>>([])
const loading = ref(false)
const error = ref('')
let debounce: ReturnType<typeof setTimeout> | null = null

async function load() {
  loading.value = true
  error.value = ''
  try {
    const path = query.value.trim()
      ? `/api/vault/search?q=${encodeURIComponent(query.value.trim())}`
      : '/api/vault/entities'
    entities.value = await api.get(path)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Entity search failed'
  } finally {
    loading.value = false
  }
}

watch(() => props.visible, visible => {
  if (visible && entities.value.length === 0) load()
})

watch(query, () => {
  if (debounce) clearTimeout(debounce)
  debounce = setTimeout(load, 180)
})
</script>

<template>
  <Transition name="browser">
    <aside v-if="visible" class="entity-browser" aria-label="Entity browser">
      <div class="browser-head">
        <Search :size="14" />
        <input v-model="query" autofocus placeholder="Search or browse the vault…" />
        <button @click="emit('close')"><X :size="14" /></button>
      </div>
      <div class="browser-results">
        <div v-if="loading" class="browser-empty">Searching…</div>
        <div v-else-if="error" class="browser-error">{{ error }}</div>
        <div v-else-if="!entities.length" class="browser-empty">No matching entities.</div>
        <div
          v-for="entity in entities"
          v-else
          :key="`${entity.entityType}-${entity.slug}`"
          class="entity-result"
        >
          <span class="entity-type">{{ entity.entityType }}</span>
          <button class="entity-open" @click="emit('open', entity.entityType, entity.slug)">
            <span class="entity-name">{{ entity.data.name ?? entity.slug }}</span>
          </button>
          <span v-if="entity.data.role || entity.data.type" class="entity-detail">
            {{ entity.data.role ?? entity.data.type }}
          </span>
          <button
            class="pin-btn"
            title="Pin to session watch"
            @click="emit('pin', { type: entity.entityType, slug: entity.slug, name: String(entity.data.name ?? entity.slug) })"
          ><Pin :size="11" /></button>
        </div>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.entity-browser {
  position: absolute;
  inset: 42px 18px 18px;
  z-index: 15;
  display: flex;
  flex-direction: column;
  background: color-mix(in srgb, var(--bg-primary) 96%, transparent);
  border: 1px solid rgba(208, 152, 92, 0.35);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  backdrop-filter: blur(14px);
}
.browser-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  color: var(--accent);
  border-bottom: 1px solid var(--border);
}
.browser-head input {
  flex: 1;
  border: none;
  background: none;
  outline: none;
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
}
.browser-head button {
  border: none;
  background: none;
  color: var(--text-muted);
  cursor: pointer;
}
.browser-results { overflow-y: auto; padding: 6px; }
.entity-result {
  width: 100%;
  display: grid;
  grid-template-columns: 76px minmax(120px, 1fr) minmax(80px, .6fr) 24px;
  gap: 10px;
  align-items: baseline;
  padding: 8px 10px;
  background: none;
  color: var(--text-primary);
  text-align: left;
  border-radius: var(--radius-sm);
}
.entity-result:hover, .entity-result:focus-visible { background: var(--bg-hover); outline: none; }
.entity-open, .pin-btn {
  border: none; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; padding: 0;
}
.pin-btn { color: var(--text-muted); display: inline-flex; justify-content: center; }
.pin-btn:hover { color: var(--accent); }
.entity-type { color: var(--accent); font-size: 9px; text-transform: uppercase; letter-spacing: 1px; }
.entity-name { font-family: var(--font-display); font-size: 14px; }
.entity-detail { color: var(--text-muted); font-size: 11px; }
.browser-empty, .browser-error { padding: 28px; text-align: center; color: var(--text-muted); font-size: 12px; }
.browser-error { color: var(--red); }
.browser-enter-active, .browser-leave-active { transition: opacity .14s ease, transform .14s ease; }
.browser-enter-from, .browser-leave-to { opacity: 0; transform: translateY(5px); }
</style>
