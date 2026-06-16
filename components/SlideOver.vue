<script setup lang="ts">
const { state, close } = useSlideOver()
const entity = ref<{ data: Record<string, unknown>; body: string; obsidianUri?: string } | null>(null)
const api = useApi()

watch(() => [state.value.entityType, state.value.entitySlug], async ([type, slug]) => {
  if (type && slug) {
    entity.value = await api.get(`/api/vault/${type}/${slug}`)
  } else {
    entity.value = null
  }
})

const detailPath = computed(() => {
  if (!state.value.entityType || !state.value.entitySlug) return null
  return `/world/${state.value.entityType}/${state.value.entitySlug}`
})
</script>

<template>
  <Transition name="slide">
    <div v-if="state.isOpen" class="slideover">
      <div class="slideover-header">
        <span class="slideover-type">{{ state.entityType }}</span>
        <span class="slideover-name">{{ entity?.data?.name ?? '...' }}</span>
        <div class="slideover-actions">
          <a v-if="entity?.obsidianUri" :href="entity.obsidianUri" class="btn-obsidian" title="Open in Obsidian">O</a>
          <NuxtLink v-if="detailPath" :to="detailPath" class="btn-detail" title="Full detail page" @click="close">-></NuxtLink>
          <button class="slideover-close" @click="close">x</button>
        </div>
      </div>
      <div v-if="entity" class="slideover-body">
        <div class="slideover-fields">
          <div v-for="(value, key) in entity.data" :key="key" class="field">
            <span class="field-key">{{ key }}</span>
            <span class="field-value"><WikilinkBody :text="String(Array.isArray(value) ? value.join(', ') : value)" /></span>
          </div>
        </div>
        <div v-if="entity.body" class="slideover-content">
          <WikilinkBody :text="entity.body" />
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.slideover {
  position: fixed; right: 0; top: 0; bottom: 0; width: 400px;
  background: var(--bg-secondary); border-left: 1px solid var(--border);
  z-index: 50; display: flex; flex-direction: column; overflow-y: auto;
}
.slide-enter-active, .slide-leave-active { transition: transform 0.2s; }
.slide-enter-from, .slide-leave-to { transform: translateX(100%); }
.slideover-header {
  display: flex; align-items: center; gap: 8px;
  padding: 14px 16px; border-bottom: 1px solid var(--border); flex-shrink: 0;
}
.slideover-type { color: var(--accent); font-size: 11px; text-transform: uppercase; }
.slideover-name { color: var(--text-primary); font-weight: 600; font-size: 14px; flex: 1; }
.slideover-actions { display: flex; gap: 4px; align-items: center; }
.btn-obsidian, .btn-detail {
  font-size: 11px; color: var(--text-muted); text-decoration: none;
  border: 1px solid var(--border); border-radius: 4px; padding: 2px 6px;
}
.btn-obsidian:hover, .btn-detail:hover { color: var(--accent); border-color: var(--accent); }
.slideover-close { background: none; border: none; color: var(--text-muted); font-size: 14px; padding: 4px 8px; cursor: pointer; }
.slideover-body { padding: 16px; }
.slideover-fields { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
.field { display: flex; gap: 8px; }
.field-key { color: var(--text-muted); font-size: 12px; text-transform: uppercase; min-width: 80px; }
.field-value { color: var(--text-primary); font-size: 13px; }
.slideover-content {
  color: var(--text-secondary); font-size: 13px; line-height: 1.7;
  white-space: pre-wrap; border-top: 1px solid var(--border); padding-top: 16px;
}
</style>
