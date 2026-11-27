<script setup lang="ts">
import type { EntitySearchResult } from '~/types/entities'

const { isOpen, close } = useCommandPalette()

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    useCommandPalette().toggle()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

const slideOver = useSlideOver()

function selectResult(result: EntitySearchResult) {
  slideOver.open(result.entityType, result.slug)
  close()
}
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="palette-overlay" @click.self="close">
      <div class="palette">
        <EntitySearch
          placeholder="Search or browse entities…"
          @select="selectResult"
          @close="close"
        />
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
  background: var(--bg-secondary); border: 1px solid var(--accent-line);
  border-radius: var(--radius-xl); width: 520px; max-height: 420px;
  overflow: hidden; display: flex; flex-direction: column;
  box-shadow: var(--shadow-overlay);
}
.palette :deep(.search-field) { padding: 16px 20px; }
.palette :deep(.search-field input) { font-size: 15px; }
</style>
