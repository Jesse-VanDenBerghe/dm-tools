<script setup lang="ts">
const route = useRoute()
const api = useApi()
const entityType = route.params.type as string
const slug = route.params.slug as string

const { data: entity } = await useAsyncData(`entity-${entityType}-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; slug: string }>(`/api/vault/${entityType}/${slug}`)
)
</script>

<template>
  <div class="entity-detail">
    <NuxtLink :to="`/world/${entityType}`" class="back-link">&larr; Back to list</NuxtLink>

    <div v-if="entity" class="entity-content">
      <div class="entity-header">
        <span class="entity-type">{{ entityType }}</span>
        <h1>{{ entity.data.name }}</h1>
      </div>

      <div class="fields">
        <div v-for="(value, key) in entity.data" :key="key" class="field">
          <span class="field-key">{{ key }}</span>
          <span class="field-value">{{ Array.isArray(value) ? value.join(', ') : value }}</span>
        </div>
      </div>

      <div v-if="entity.body" class="body-content">
        {{ entity.body }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.entity-detail { padding: 32px; max-width: 800px; }
.back-link { color: var(--text-muted); font-size: 13px; display: block; margin-bottom: 16px; }
.entity-header { margin-bottom: 20px; }
.entity-type { color: var(--accent); font-size: 11px; text-transform: uppercase; }
h1 { font-size: 24px; font-weight: 600; }
.fields { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 20px; display: flex; flex-direction: column; gap: 10px; }
.field { display: flex; gap: 12px; }
.field-key { color: var(--text-muted); font-size: 12px; text-transform: uppercase; min-width: 100px; }
.field-value { color: var(--text-primary); font-size: 13px; }
.body-content { color: var(--text-secondary); font-size: 14px; line-height: 1.7; white-space: pre-wrap; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 20px; }
</style>
