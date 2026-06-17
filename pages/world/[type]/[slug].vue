<script setup lang="ts">
import { ArrowLeft, ExternalLink } from '@lucide/vue'

const route = useRoute()
const api = useApi()
const entityType = route.params.type as string
const slug = route.params.slug as string
const entityColor = useEntityColor(entityType)

const { data: entity } = await useAsyncData(`entity-${entityType}-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; slug: string; obsidianUri?: string }>(`/api/vault/${entityType}/${slug}`)
)
</script>

<template>
  <div class="entity-detail">
    <NuxtLink :to="`/world/${entityType}`" class="back-link"><ArrowLeft :size="14" /> Back to list</NuxtLink>

    <div v-if="entity" class="entity-content">
      <div class="entity-header">
        <div class="entity-header-top">
          <span class="entity-type" :style="{ color: entityColor.color }">{{ entityType }}</span>
          <a v-if="entity.obsidianUri" :href="entity.obsidianUri" class="btn-obsidian"><ExternalLink :size="14" /> Open in Obsidian</a>
        </div>
        <h1>{{ entity.data.name }}</h1>
      </div>

      <div class="fields">
        <div v-for="(value, key) in entity.data" :key="key" class="field">
          <span class="field-key">{{ key }}</span>
          <span class="field-value"><WikilinkBody :text="String(Array.isArray(value) ? value.join(', ') : value)" /></span>
        </div>
      </div>

      <div v-if="entity.body" class="body-content">
        <WikilinkBody :text="entity.body" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.entity-detail { padding: 32px; max-width: 800px; }
.back-link { color: var(--text-muted); font-size: 13px; display: inline-flex; align-items: center; gap: 4px; margin-bottom: 16px; text-decoration: none; }
.entity-header { margin-bottom: 20px; }
.entity-header-top { display: flex; justify-content: space-between; align-items: center; }
.entity-type { font-size: 11px; text-transform: uppercase; }
.btn-obsidian {
  font-size: 12px; color: var(--text-muted); text-decoration: none;
  border: 1px solid var(--border); border-radius: 6px; padding: 4px 10px;
  display: inline-flex; align-items: center; gap: 4px;
}
.btn-obsidian:hover { color: var(--accent); border-color: var(--accent); }
h1 { font-size: 24px; font-weight: 600; }
.fields { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 20px; display: flex; flex-direction: column; gap: 10px; }
.field { display: flex; gap: 12px; }
.field-key { color: var(--text-muted); font-size: 12px; text-transform: uppercase; min-width: 100px; }
.field-value { color: var(--text-primary); font-size: 13px; }
.body-content { color: var(--text-secondary); font-size: 14px; line-height: 1.7; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 20px; }
</style>
