<script setup lang="ts">
const props = defineProps<{
  entityType: string
  slug: string
  data: Record<string, unknown>
}>()

const slideOver = useSlideOver()
const entityColor = useEntityColor(props.entityType)
</script>

<template>
  <div class="entity-card" :style="{ borderColor: entityColor.color }" @click="slideOver.open(entityType, slug)">
    <div class="entity-header">
      <span class="entity-type" :style="{ color: entityColor.color }">{{ entityType }}</span>
      <span v-if="data.status" class="entity-status">{{ data.status }}</span>
    </div>
    <div class="entity-name">{{ data.name }}</div>
    <div v-if="data.tags && (data.tags as string[]).length" class="entity-tags">
      <span v-for="tag in (data.tags as string[])" :key="tag" class="tag">{{ tag }}</span>
    </div>
  </div>
</template>

<style scoped>
.entity-card {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: 8px; padding: 12px 14px; cursor: pointer; transition: border-color 0.1s;
  border-left: 3px solid;
}
.entity-card:hover { filter: brightness(1.1); }
.entity-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.entity-type { font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
.entity-status { font-size: 10px; color: var(--text-muted); }
.entity-name { color: var(--text-primary); font-size: 14px; font-weight: 600; margin-bottom: 6px; }
.entity-tags { display: flex; gap: 4px; flex-wrap: wrap; }
.tag { background: var(--bg-tertiary); color: var(--text-secondary); font-size: 10px; padding: 2px 8px; border-radius: 8px; }
</style>
