<script setup lang="ts">
const { isOpen, close } = useCommandPalette()
const searchQuery = ref('')
const results = ref<Array<{ data: Record<string, unknown>; slug: string; entityType: string }>>([])
const api = useApi()

watch(searchQuery, async (q) => {
  if (q.length < 2) {
    results.value = []
    return
  }
  results.value = await api.get(`/api/vault/search?q=${encodeURIComponent(q)}`)
})

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    useCommandPalette().toggle()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

const slideOver = useSlideOver()

function selectResult(result: { entityType: string; slug: string }) {
  slideOver.open(result.entityType, result.slug)
  close()
  searchQuery.value = ''
  results.value = []
}
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="palette-overlay" @click.self="close">
      <div class="palette">
        <input
          v-model="searchQuery"
          class="palette-input"
          placeholder="Search entities..."
          autofocus
          @keydown.escape="close"
        />
        <div v-if="results.length" class="palette-results">
          <div
            v-for="result in results"
            :key="`${result.entityType}-${result.slug}`"
            class="palette-result"
            @click="selectResult(result)"
          >
            <span class="result-type">{{ result.entityType }}</span>
            <span class="result-name">{{ result.data.name }}</span>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.palette-overlay {
  position: fixed; inset: 0;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
  display: flex; justify-content: center; padding-top: 18vh; z-index: 100;
}
.palette {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-xl); width: 520px; max-height: 420px;
  overflow: hidden; display: flex; flex-direction: column;
  box-shadow: var(--shadow-overlay);
}
.palette-input {
  padding: 16px 20px; border: none;
  border-bottom: 1px solid var(--border); border-radius: var(--radius-xl) var(--radius-xl) 0 0;
  font-size: 15px; background: var(--bg-secondary);
}
.palette-input:focus { box-shadow: none; }
.palette-results { overflow-y: auto; padding: 6px; }
.palette-result {
  display: flex; align-items: center; gap: 10px;
  padding: 10px 14px; border-radius: var(--radius-md); cursor: pointer;
  transition: background var(--transition-fast);
}
.palette-result:hover { background: var(--bg-tertiary); }
.result-type { color: var(--accent); font-size: 11px; text-transform: uppercase; width: 60px; flex-shrink: 0; font-weight: 600; letter-spacing: 0.3px; }
.result-name { color: var(--text-primary); font-size: 14px; }
</style>
