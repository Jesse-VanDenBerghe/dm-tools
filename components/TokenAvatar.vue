<script setup lang="ts">
import { computed } from 'vue'
import type { TokenImage } from '~/server/utils/tableTokens'
import { tokenBackground } from '~/utils/tokenCrop'

// A round token picture; without one it renders the slot (the list's own initials or icon).
const props = defineProps<{ image: TokenImage | null | undefined; size?: number | string; side?: 'pc' | 'adversary' }>()
const style = computed(() => {
  const s = props.size ?? 32
  const px = typeof s === 'number' ? `${s}px` : s
  return { width: px, height: px, ...tokenBackground(props.image) }
})
</script>

<template>
  <span v-if="image" class="token-avatar" :class="side" :style="style" aria-hidden="true" />
  <slot v-else />
</template>

<style scoped>
.token-avatar {
  display: inline-block; flex-shrink: 0; border-radius: 50%;
  background-color: #0d0d12; border: 2px solid var(--border, #444);
}
.token-avatar.pc { border-color: var(--accent); }
.token-avatar.adversary { border-color: var(--red); }
</style>
