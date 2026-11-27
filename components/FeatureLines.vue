<script setup lang="ts">
// lines from describeFeature/describeSteps; leading spaces are nesting
const props = defineProps<{ lines: string[] }>()
const rows = computed(() => props.lines.map(line => ({ indent: (line.length - line.trimStart().length) * 6, text: line.trim() })))
</script>

<template>
  <ul class="feature-lines">
    <li v-for="(row, n) in rows" :key="n" :style="{ paddingLeft: `${row.indent}px` }">{{ row.text }}</li>
  </ul>
</template>

<style scoped>
.feature-lines { margin: 0; padding: 0 0 0 10px; list-style: none; border-left: 1px solid var(--accent-line); line-height: 1.6; color: var(--text-secondary); }
</style>
