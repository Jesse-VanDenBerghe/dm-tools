<script setup lang="ts">
import { ExternalLink, ArrowRight, X } from '@lucide/vue'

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

const entityColor = useEntityColor(computed(() => state.value.entityType ?? ''))

const entityKey = computed(() => `${state.value.entityType}-${state.value.entitySlug}`)
</script>

<template>
  <Transition name="slide">
    <div v-if="state.isOpen" class="slideover">
      <div class="slideover-inner">
        <div class="slideover-header">
          <span class="slideover-type" :style="{ color: entityColor.color }">{{ state.entityType }}</span>
          <span class="slideover-name">{{ entity?.data?.name ?? '...' }}</span>
          <div class="slideover-actions">
            <a v-if="entity?.obsidianUri" :href="entity.obsidianUri" class="btn-obsidian" title="Open in Obsidian"><ExternalLink :size="14" /></a>
            <NuxtLink v-if="detailPath" :to="detailPath" class="btn-detail" title="Full detail page" @click="close"><ArrowRight :size="14" /></NuxtLink>
            <button class="slideover-close" @click="close"><X :size="14" /></button>
          </div>
        </div>
        <div v-if="entity" :key="entityKey" class="slideover-body">
          <div class="slideover-fields">
            <div v-for="(value, key) in entity.data" :key="key" class="field">
              <span class="field-key">{{ key }}</span>
              <span class="field-value"><WikilinkBody :text="String(Array.isArray(value) ? value.join(', ') : value)" /></span>
            </div>
          </div>
          <div v-if="entity.body" class="slideover-content">
            <WikilinkBody :text="entity.body" />
          </div>
          <div v-if="entity.data.image" class="slideover-attachments">
            <div class="attachments-header">Attachments</div>
            <a :href="`/api/vault/${state.entityType}/${state.entitySlug}/image/${entity.data.image}`" target="_blank" class="attachment-item">
              <img :src="`/api/vault/${state.entityType}/${state.entitySlug}/image/${entity.data.image}`" :alt="String(entity.data.image)" />
              <span class="attachment-name">{{ entity.data.image }}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.slideover {
  background: var(--bg-secondary);
  border-left: 1px solid var(--border);
  box-shadow: -4px 0 16px rgba(0, 0, 0, 0.3);
  display: flex; flex-direction: column;
  height: 100vh;
  overflow: hidden;
}
.slideover-inner {
  min-width: 0; width: 100%;
  flex: 1; overflow-y: auto;
  display: flex; flex-direction: column;
}
.slide-enter-active, .slide-leave-active { transition: flex var(--transition-base) ease-out, opacity var(--transition-base) ease-out, min-width var(--transition-base) ease-out; }
.slide-enter-from, .slide-leave-to { flex: 0; min-width: 0; opacity: 0; }
.slideover-header {
  display: flex; align-items: center; gap: 8px;
  padding: 14px 18px; border-bottom: 1px solid var(--border); flex-shrink: 0;
}
.slideover-type { font-size: 11px; text-transform: uppercase; font-weight: 600; letter-spacing: 0.3px; }
.slideover-name { color: var(--text-primary); font-weight: 600; font-size: 14px; flex: 1; min-width: 0; font-family: var(--font-display); }
.slideover-actions { display: flex; gap: 4px; align-items: center; flex-shrink: 0; }
.btn-obsidian, .btn-detail {
  color: var(--text-muted); text-decoration: none;
  border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 5px;
  display: inline-flex; align-items: center; justify-content: center;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}
.btn-obsidian:hover, .btn-detail:hover { color: var(--accent); border-color: var(--accent); text-decoration: none; }
.slideover-close {
  background: none; border: none; color: var(--text-muted); padding: 5px;
  cursor: pointer; display: inline-flex; align-items: center;
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast), background var(--transition-fast);
}
.slideover-close:hover { color: var(--text-primary); background: var(--bg-tertiary); }
.slideover-body { padding: 18px; overflow-wrap: break-word; }
.slideover-fields { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
.field { display: flex; gap: 8px; }
.field-key { color: var(--text-muted); font-size: 11px; text-transform: uppercase; min-width: 80px; flex-shrink: 0; font-weight: 600; letter-spacing: 0.3px; padding-top: 1px; }
.field-value { color: var(--text-primary); font-size: 13px; min-width: 0; }
.slideover-content {
  color: var(--text-secondary); font-size: 13px; line-height: 1.7;
  border-top: 1px solid var(--border); padding-top: 16px;
}
.slideover-attachments {
  border-top: 1px solid var(--border); padding-top: 16px; margin-top: 16px;
}
.attachments-header {
  font-size: 11px; font-weight: 600; text-transform: uppercase;
  letter-spacing: 0.3px; color: var(--text-muted); margin-bottom: 10px;
}
.attachment-item {
  display: inline-block; text-decoration: none; color: var(--text-secondary);
}
.attachment-item img {
  max-width: 100%; max-height: 200px; border-radius: 6px;
  border: 1px solid var(--border); display: block;
}
.attachment-item img:hover { border-color: var(--accent); }
.attachment-name {
  font-size: 12px; color: var(--text-muted); margin-top: 4px; display: block;
}
</style>
