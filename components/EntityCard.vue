<script setup lang="ts">
const props = defineProps<{
  entityType: string
  slug: string
  data: Record<string, unknown>
  noLink?: boolean
}>()

const emit = defineEmits<{ click: [] }>()

const entityColor = useEntityColor(props.entityType)
</script>

<template>
  <div v-if="noLink" class="entity-card ui-row" @click="emit('click')">
    <div class="entity-header">
      <span class="entity-type ui-label" :style="{ color: entityColor.color }">{{ entityType }}</span>
      <span v-if="data.status" class="entity-status ui-chip">{{ data.status }}</span>
    </div>
    <div class="entity-name ui-row-title">{{ data.name }}</div>
    <div v-if="data.tags && (data.tags as string[]).length" class="entity-tags ui-row-meta">
      <span v-for="tag in (data.tags as string[])" :key="tag" class="tag">{{ tag }}</span>
    </div>
  </div>
  <NuxtLink v-else :to="`/world/${entityType}/${slug}`" class="entity-card ui-row">
    <div class="entity-header">
      <span class="entity-type ui-label" :style="{ color: entityColor.color }">{{ entityType }}</span>
      <span v-if="data.status" class="entity-status ui-chip">{{ data.status }}</span>
    </div>
    <div class="entity-name ui-row-title">{{ data.name }}</div>
    <div v-if="data.tags && (data.tags as string[]).length" class="entity-tags ui-row-meta">
      <span v-for="tag in (data.tags as string[])" :key="tag" class="tag">{{ tag }}</span>
    </div>
  </NuxtLink>
</template>

<style scoped>
/* row look from .ui-row; stacked instead of inline */
.entity-card { flex-direction: column; align-items: stretch; gap: 4px; color: inherit; text-decoration: none; cursor: pointer; }
.entity-card:hover { background: linear-gradient(90deg, var(--accent-bg), transparent 85%); text-decoration: none; }
.entity-header { display: flex; justify-content: space-between; align-items: center; }
.entity-tags { display: flex; gap: 8px; flex-wrap: wrap; }
.tag::before { content: '#'; }
</style>
