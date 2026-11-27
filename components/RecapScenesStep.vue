<script setup lang="ts">
import { Archive, ArchiveRestore } from '@lucide/vue'
import type { TimelineEvent } from '~/server/utils/db'

const props = defineProps<{ sessionId: number }>()

const api = useApi()
type Scene = { slug: string; data: Record<string, unknown> }
const played = ref<Scene[]>([])
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    const [events, scenes] = await Promise.all([
      api.get<TimelineEvent[]>(`/api/sessions/${props.sessionId}/timeline`),
      api.get<Scene[]>('/api/vault/entities?type=scene'),
    ])
    // played = a scene the timeline logged anything in, in the order it came up
    const slugs = [...new Set(events.filter(e => !e.deleted && e.sceneSlug).map(e => e.sceneSlug!))]
    const bySlug = new Map(scenes.map(s => [s.slug, s]))
    played.value = slugs.flatMap(slug => bySlug.get(slug) ?? [])
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not load the played scenes.'
  } finally {
    loading.value = false
  }
})

const isArchived = (s: Scene) => s.data.status === 'archived'

async function toggle(scene: Scene) {
  // unarchiving puts the scene back as available, as on the scene list
  const status = isArchived(scene) ? 'available' : 'archived'
  error.value = ''
  try {
    await api.put(`/api/vault/scene/${scene.slug}`, { data: { status } })
    played.value = played.value.map(s => s === scene ? { ...s, data: { ...s.data, status } } : s)
  } catch (cause) {
    error.value = `Could not ${status === 'archived' ? 'archive' : 'unarchive'} ${scene.data.name ?? scene.slug}: ${cause instanceof Error ? cause.message : 'save failed'}`
  }
}
</script>

<template>
  <div class="scenes-step">
    <h2 class="ui-section-heading">Played scenes <span class="ui-section-meta">Archive the ones that are done; they leave the scene list and the prep board</span></h2>
    <p v-if="error" class="ui-error" role="alert">{{ error }}</p>
    <p v-if="loading" class="ui-help">Loading…</p>
    <p v-else-if="!played.length" class="ui-help">No scenes were played this session.</p>
    <ul v-else class="ui-list">
      <li v-for="scene in played" :key="scene.slug" class="ui-row">
        <NuxtLink :to="`/world/scene/${scene.slug}`" class="ui-row-title">{{ scene.data.name ?? scene.slug }}</NuxtLink>
        <span v-if="scene.data.status" class="ui-row-meta">{{ scene.data.status }}</span>
        <div class="ui-row-actions">
          <button type="button" class="ui-text-btn archive-btn" :aria-label="`${isArchived(scene) ? 'Unarchive' : 'Archive'} ${scene.data.name ?? scene.slug}`" @click="toggle(scene)">
            <component :is="isArchived(scene) ? ArchiveRestore : Archive" :size="14" />
            {{ isArchived(scene) ? 'Unarchive' : 'Archive' }}
          </button>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* scenes-step-only pieces; shared looks live in assets/css/ui.css */
.archive-btn { display: inline-flex; align-items: center; gap: 5px; }
</style>
