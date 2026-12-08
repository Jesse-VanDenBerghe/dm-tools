<script setup lang="ts">
defineProps<{ eyebrow?: string; title?: string; titleColor?: string; stats?: string; backdrop?: string[] }>()
</script>

<template>
  <header class="hero">
    <div v-if="backdrop?.length" class="ui-backdrop" aria-hidden="true">
      <div v-for="u in backdrop" :key="u" class="ui-backdrop-img" :style="{ backgroundImage: `url(&quot;${u}&quot;)` }" />
    </div>
    <div class="hero-main">
      <div v-if="eyebrow" class="eyebrow">{{ eyebrow }}</div>
      <div class="title-row">
        <div class="title-block">
          <slot name="title"><h1 class="title" :style="titleColor ? { color: titleColor } : undefined">{{ title }}</h1></slot>
          <span v-if="stats" class="stats">{{ stats }}</span>
        </div>
        <slot name="action" />
      </div>
      <slot />
    </div>
  </header>
</template>

<style scoped>
/* same language as the world list header; the page supplies 28px/32px padding */
/* the top padding leaves room for the layout's floating bar (back link, Quill) and lets the backdrop breathe */
.hero { position: relative; margin: -28px -32px 8px; padding: 56px 32px 24px; }
.hero-main { position: relative; }
.eyebrow { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--accent); }
.title-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-top: 6px; flex-wrap: wrap; }
.title-block { flex: 1 1 auto; display: flex; align-items: baseline; gap: 16px; flex-wrap: wrap; min-width: 0; }
.title { font-family: var(--font-display); font-size: 38px; font-weight: 400; margin: 0; line-height: 1.1; color: var(--text-primary); overflow-wrap: anywhere; }
.stats { font-size: 13px; color: var(--text-secondary); }
@media (max-width: 600px) {
  .hero { margin: -28px -16px 8px; padding: 56px 16px 20px; }
  .title { font-size: 30px; }
}
@container page (max-width: 640px) {
  .hero { margin: -24px -16px 8px; padding: 52px 16px 20px; }
  .title { font-size: 28px; }
}
</style>
