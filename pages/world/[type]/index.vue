<script setup lang="ts">
const route = useRoute()
const api = useApi()
const entityType = route.params.type as string

const { data: entities } = await useAsyncData(`entities-${entityType}`, () =>
  api.get<Array<{ data: Record<string, unknown>; slug: string }>>(`/api/vault/entities?type=${entityType}`)
)

const typeLabels: Record<string, string> = {
  npc: 'NPCs',
  location: 'Locations',
  faction: 'Factions',
  item: 'Items',
  lore: 'Lore',
}
</script>

<template>
  <div class="entity-list-page">
    <h1>{{ typeLabels[entityType] ?? entityType }}</h1>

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
.entity-list-page { padding: 32px; max-width: 1000px; }
h1 { font-size: 24px; font-weight: 600; margin-bottom: 24px; color: var(--accent); }
.entity-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px; }
.empty { color: var(--text-muted); font-size: 13px; }
</style>
