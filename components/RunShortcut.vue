<script setup lang="ts">
import { Swords } from '@lucide/vue'

// Floating link back to the running session's Run page, on every page except that one.
const api = useApi()
const route = useRoute()
const running = ref<{ id: number; title: string } | null>(null)

async function refresh() {
  try { running.value = await api.get<{ id: number; title: string } | null>('/api/sessions/running') } catch { running.value = null }
}
watch(() => route.fullPath, refresh, { immediate: true })
const shown = computed(() => running.value && route.path !== `/sessions/${running.value.id}/run`)
</script>

<template>
  <NuxtLink v-if="shown" :to="`/sessions/${running!.id}/run`" class="run-shortcut" :aria-label="`Back to the run of ${running!.title}`">
    <span class="live-dot" aria-hidden="true" />
    <Swords :size="14" />
    <span class="ui-label ui-label-accent">Live</span>
    <span class="title">{{ running!.title }}</span>
    <span class="go">Back to run</span>
  </NuxtLink>
</template>

<style scoped>
.run-shortcut {
  position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%); z-index: 280;
  display: inline-flex; align-items: center; gap: 10px; padding: 9px 18px;
  border: 1px solid var(--accent-border); border-radius: 999px;
  background: linear-gradient(90deg, var(--accent-bg), transparent 140%), var(--bg-secondary);
  box-shadow: 0 6px 24px rgba(0, 0, 0, .45); color: var(--text-primary); text-decoration: none; font-size: 13px;
  transition: border-color var(--transition-fast), transform var(--transition-fast);
}
.run-shortcut:hover { border-color: var(--accent); color: var(--text-primary); text-decoration: none; transform: translateX(-50%) translateY(-1px); }
.run-shortcut svg { color: var(--accent); }
.live-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--green); box-shadow: 0 0 0 3px color-mix(in srgb, var(--green) 25%, transparent); animation: pulse 2s ease-in-out infinite; }
.title { font-family: var(--font-display); font-size: 15px; white-space: nowrap; max-width: 30vw; overflow: hidden; text-overflow: ellipsis; }
.go { color: var(--accent); }
@keyframes pulse { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .live-dot { animation: none; } .run-shortcut { transition: none; } }
</style>
