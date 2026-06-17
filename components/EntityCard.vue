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
  <div v-if="noLink" class="entity-card" :style="{ borderColor: entityColor.color }" @click="emit('click')">
    <div class="entity-header">
      <span class="entity-type" :style="{ color: entityColor.color }">{{ entityType }}</span>
      <span v-if="data.status" class="entity-status">{{ data.status }}</span>
    </div>
    <div class="entity-name">{{ data.name }}</div>
    <div v-if="data.tags && (data.tags as string[]).length" class="entity-tags">
      <span v-for="tag in (data.tags as string[])" :key="tag" class="tag">{{ tag }}</span>
    </div>
  </div>
  <NuxtLink v-else :to="`/world/${entityType}/${slug}`" class="entity-card" :style="{ borderColor: entityColor.color }">
    <div class="entity-header">
      <span class="entity-type" :style="{ color: entityColor.color }">{{ entityType }}</span>
      <span v-if="data.status" class="entity-status">{{ data.status }}</span>
    </div>
    <div class="entity-name">{{ data.name }}</div>
    <div v-if="data.tags && (data.tags as string[]).length" class="entity-tags">
      <span v-for="tag in (data.tags as string[])" :key="tag" class="tag">{{ tag }}</span>
    </div>
  </NuxtLink>
</template>

<style scoped>
.entity-card {
  display: block; text-decoration: none; color: inherit;
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 14px 16px; cursor: pointer;
  border-left: 3px solid;
  transition: transform var(--transition-fast), border-color var(--transition-fast),
              box-shadow var(--transition-fast), background var(--transition-fast);
}
.entity-card:hover {
  transform: translateY(-1px);
  border-color: var(--border-hover);
  box-shadow: var(--shadow-sm);
  background: var(--bg-hover);
  text-decoration: none;
}
.entity-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.entity-type { font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600; }
.entity-status { font-size: 10px; color: var(--text-muted); text-transform: capitalize; }
.entity-name { color: var(--text-primary); font-size: 14px; font-weight: 600; margin-bottom: 8px; }
.entity-tags { display: flex; gap: 5px; flex-wrap: wrap; }
.tag {
  background: var(--bg-tertiary); color: var(--text-secondary);
  font-size: 10px; padding: 2px 8px; border-radius: 10px;
  border: 1px solid var(--border);
}
</style>
