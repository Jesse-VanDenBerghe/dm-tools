<script setup lang="ts">
defineProps<{ eyebrow?: string; title?: string; titleColor?: string; stats?: string; backdrop?: string[] }>()
</script>

<template>
  <header class="hero">
    <div v-if="backdrop?.length" class="hero-backdrop" aria-hidden="true">
      <div v-for="u in backdrop" :key="u" class="hero-backdrop-img" :style="{ backgroundImage: `url(&quot;${u}&quot;)` }" />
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
.hero { position: relative; margin: -28px -32px 8px; padding: 28px 32px 24px; }
.hero-backdrop {
  position: absolute; inset: 0; display: flex; opacity: 0.35; pointer-events: none;
  -webkit-mask-image: linear-gradient(to bottom, #000a, transparent 90%);
  mask-image: linear-gradient(to bottom, #000a, transparent 90%);
}
.hero-backdrop-img { flex: 1; background-size: cover; background-position: center; }
.hero-main { position: relative; }
.eyebrow { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--accent); }
.title-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-top: 6px; flex-wrap: wrap; }
.title-block { flex: 1 1 auto; display: flex; align-items: baseline; gap: 16px; flex-wrap: wrap; min-width: 0; }
.title { font-family: var(--font-display); font-size: 38px; font-weight: 400; margin: 0; line-height: 1.1; color: var(--text-primary); }
.stats { font-size: 13px; color: var(--text-secondary); }
@media (max-width: 600px) {
  .hero { margin: -28px -16px 8px; padding: 28px 16px 20px; }
  .title { font-size: 30px; }
}
</style>
