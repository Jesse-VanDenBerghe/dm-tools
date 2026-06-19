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
  border-radius: var(--radius-md); padding: 16px; cursor: pointer;
  border-left: 3px solid;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.entity-card:hover {
  border-color: var(--border-hover);
  background: var(--bg-hover);
  text-decoration: none;
}
.entity-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.entity-type {
  font-size: 9px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 600;
}
.entity-status { font-size: 9px; color: var(--text-muted); text-transform: uppercase; letter-spacing: 1px; }
.entity-name {
  color: var(--text-primary); font-family: var(--font-display); font-size: 15px; font-weight: 400; margin-bottom: 8px;
}
.entity-tags { display: flex; gap: 5px; flex-wrap: wrap; }
.tag {
  color: var(--text-muted);
  font-size: 10px; padding: 0;
}
.tag::before { content: '#'; }
</style>
