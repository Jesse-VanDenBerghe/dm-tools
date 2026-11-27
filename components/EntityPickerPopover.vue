<script setup lang="ts">
import { X } from '@lucide/vue'
import type { EntitySearchResult } from '~/types/entities'

withDefaults(defineProps<{ visible: boolean; entityTypes?: string[]; excludedSlugs?: string[]; label?: string }>(), {
  entityTypes: () => [], excludedSlugs: () => [], label: 'Select entity',
})

const emit = defineEmits<{
  select: [entity: { entityType: string; entitySlug: string; name: string }]
  close: []
}>()

function select(entity: EntitySearchResult) {
  emit('select', {
    entityType: entity.entityType,
    entitySlug: entity.slug,
    name: String(entity.data.name ?? entity.slug),
  })
}
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="picker-backdrop" @click.self="emit('close')">
      <div class="picker-popover" role="dialog" aria-modal="true" :aria-label="label">
        <button class="picker-close" title="Close" @click="emit('close')"><X :size="13" /></button>
        <EntitySearch
          placeholder="Search or browse entities…"
          selection-hint="select"
          :entity-types="entityTypes"
          :excluded-slugs="excludedSlugs"
          @select="select"
          @close="emit('close')"
        />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.picker-backdrop {
  position: fixed; inset: 0; z-index: 500; display: grid; place-items: center;
  padding: 20px; background: rgba(0, 0, 0, .55); backdrop-filter: blur(3px);
}
.picker-popover {
  position: relative; width: min(520px, 94vw); height: min(520px, 80vh);
  display: flex; background: var(--bg-secondary); border: 1px solid var(--accent-line);
  border-radius: var(--radius-lg); box-shadow: var(--shadow-overlay); overflow: hidden;
}
.picker-close {
  position: absolute; z-index: 2; top: 9px; right: 9px;
  width: 26px; height: 26px; display: grid; place-items: center;
  padding: 0; border: none; background: var(--bg-secondary); color: var(--text-muted);
}
.picker-close:hover { color: var(--text-primary); }
.picker-popover :deep(.search-field) { padding-right: 46px; }
</style>
