<script setup lang="ts">
import { Plus } from '@lucide/vue'

const route = useRoute()
const api = useApi()
const entityType = route.params.type as string
const entityColor = useEntityColor(entityType)

const { data: entities } = await useAsyncData(`entities-${entityType}`, () =>
  api.get<Array<{ data: Record<string, unknown>; slug: string }>>(`/api/vault/entities?type=${entityType}`)
)

const typeLabels: Record<string, string> = {
  npc: 'NPCs',
  location: 'Locations',
  faction: 'Factions',
  item: 'Items',
  lore: 'Lore',
  scene: 'Scenes',
}

const singularLabels: Record<string, string> = {
  npc: 'NPC',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  scene: 'Scene',
}
</script>

<template>
  <div class="entity-list-page">
    <div class="page-header">
      <h1 :style="{ color: entityColor.color }">{{ typeLabels[entityType] ?? entityType }}</h1>
      <NuxtLink :to="`/world/${entityType}/new`" class="btn-new" :style="{ color: entityColor.color, borderColor: entityColor.color }">
        <Plus :size="14" /> New {{ singularLabels[entityType] ?? entityType }}
      </NuxtLink>
    </div>

    <div v-if="entities?.length" class="entity-grid">
      <EntityCard
        v-for="e in entities"
        :key="e.slug"
        :entity-type="entityType"
        :slug="e.slug"
        :data="e.data"
      />
    </div>
    <p v-else class="empty">No {{ typeLabels[entityType]?.toLowerCase() ?? 'entities' }} yet.</p>
  </div>
</template>

<style scoped>
.entity-list-page { padding: 32px; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; }
h1 { font-family: var(--font-display); font-size: 22px; font-weight: 400; }
.btn-new {
  background: var(--accent-bg); border: 1px solid var(--accent-border); color: var(--accent);
  padding: 8px 16px; border-radius: var(--radius-md); font-size: 13px; font-weight: 600;
  text-decoration: none; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.btn-new:hover { border-color: var(--accent); text-decoration: none; }
.entity-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.empty { color: var(--text-muted); font-size: 13px; }
</style>
