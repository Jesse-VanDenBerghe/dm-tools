<script setup lang="ts">
// The one header of a session page: the page hero with the phase controls in it (the layout drops its
// top bar on session pages). Without `images` it shows the session cover set in prep.
const props = defineProps<{ sessionId: number; phase: string; eyebrow?: string; title: string; stats?: string; images?: string[] }>()

const api = useApi()
const cover = ref<string | null>(null)
onMounted(async () => {
  try {
    const { filename } = await api.get<{ filename: string | null }>(`/api/table/images?ownerType=session&ownerRef=${props.sessionId}`)
    cover.value = filename ? `/api/table/images/${filename}` : null
  } catch { /* no cover */ }
})
const shown = computed(() => props.images?.length ? props.images : cover.value ? [cover.value] : undefined)
</script>

<template>
  <PageHero :eyebrow="eyebrow" :title="title" :stats="stats" :backdrop="shown">
    <template #action>
      <div class="session-actions">
        <slot name="tools" />
        <PhaseNav :session-id="sessionId" :current-phase="phase" />
      </div>
    </template>
    <slot />
  </PageHero>
</template>

<style scoped>
.session-actions { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
</style>
