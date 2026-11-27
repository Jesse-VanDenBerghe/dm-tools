<script setup lang="ts">
import { Eye, EyeOff } from '@lucide/vue'
import type { ArtRevealCtl } from '~/composables/useArtReveal'
import type { RevealOwner } from '~/utils/revealOwner'

const props = defineProps<{ owner: RevealOwner | null; artUrl?: string | null; name?: string }>()
const ctl = inject<ArtRevealCtl | null>('artReveal', null)
const showing = computed(() => {
  const r = ctl?.reveal.value
  return !!r && !!props.owner && r.ownerType === props.owner.ownerType && r.ownerRef === props.owner.ownerRef
})
const toggle = () => showing.value ? ctl?.hide() : props.owner && ctl?.show(props.owner)
</script>

<template>
  <button v-if="ctl && (ctl.live?.value ?? true) && owner && artUrl" type="button" class="reveal-toggle" :class="{ on: showing }" :aria-pressed="showing" :aria-label="`${showing ? 'Hide' : 'Show'} ${name ?? owner.ownerRef} art`" @click="toggle">
    <EyeOff v-if="showing" :size="13" />
    <Eye v-else :size="13" />
    {{ showing ? 'Hide art' : 'Show art' }}
  </button>
</template>

<style scoped>
.reveal-toggle { display: inline-flex; align-items: center; gap: 5px; padding: 3px 0; background: none; border: none; color: var(--accent); font-size: 11px; cursor: pointer; }
.reveal-toggle:hover { text-decoration: underline; }
.reveal-toggle.on { color: var(--text-secondary); }
</style>
