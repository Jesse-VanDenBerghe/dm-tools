<template>
  <div class="app-layout" :class="layoutClass">
    <AppSidebar />
    <main class="app-main">
      <div class="app-topbar">
        <div id="page-title" class="topbar-title"></div>
        <button
          v-if="!slideOver.state.value.isOpen && slideOver.state.value.tabs.length" class="ai-toggle"
          :title="slideOver.state.value.tabs.map(t => t.name ?? t.entitySlug).join(', ')"
          :aria-label="`Reopen ${slideOver.state.value.tabs.length} entity tabs`"
          @click="slideOver.restore()"
        >
          <PanelRight :size="14" />
          <span>{{ slideOver.state.value.tabs.length }} open</span>
        </button>
        <button class="ai-toggle" :class="{ active: aiChat.state.value.isOpen }" @click="aiChat.toggle()">
          <Feather :size="14" />
          <span v-if="!aiChat.state.value.isOpen">Quill</span>
        </button>
      </div>
      <div class="app-content">
        <slot />
      </div>
    </main>
    <AiChatPanel />
    <SlideOver />
    <CommandPalette />
    <AiProposalReview />
    <TimelineToastStack />
    <RunShortcut />
  </div>
</template>

<script setup lang="ts">
import { Feather, PanelRight } from '@lucide/vue'
const aiChat = useAiChat()
const slideOver = useSlideOver()
// Show-art buttons on detail pages and in the slide-over; the run page provides its own for its subtree.
const liveReveal = useLiveReveal()
provide('artReveal', liveReveal)
const route = useRoute()
onMounted(liveReveal.sync)
watch(() => [route.path, slideOver.state.value.isOpen], liveReveal.sync)

const layoutClass = computed(() => {
  const chat = aiChat.state.value.isOpen
  const slide = slideOver.state.value.isOpen
  if (chat && slide) return 'panels-both'
  if (chat) return 'panels-chat'
  if (slide) return 'panels-slide'
  return ''
})
</script>

<style scoped>
.app-layout {
  display: flex;
  height: 100vh;
  overflow: hidden;
}
.app-main {
  flex: 65;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}
.panels-chat .app-main { flex: 65; }
.panels-slide .app-main { flex: 65; }
.panels-both .app-main { flex: 40; }

.app-layout :deep(.chat-panel) { flex: 35; min-width: clamp(260px, 34vw, 350px); }
.panels-both :deep(.chat-panel) { flex: 30; }

.app-layout :deep(.slideover) { flex: 35; min-width: clamp(260px, 34vw, 350px); }
.panels-both :deep(.slideover) { flex: 30; }
/* the top bar floats over each page's own header (PageHero, the entity banner): back link left, Quill right.
   --floating-bar is how far page headers keep their own top-right actions clear of it. */
.app-main { position: relative; --floating-bar: 44px; }
.app-topbar { position: absolute; top: 0; left: 0; right: 0; z-index: 5; pointer-events: none; }
.app-topbar :deep(a), .app-topbar :deep(button), .app-topbar > button { pointer-events: auto; }
.app-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 20px;
  border-bottom: none;
  flex-shrink: 0;
  background: transparent;
}
.topbar-title {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
}
/* no hairline: the page header starts under the floating bar */
.app-content {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  container-type: inline-size;
  container-name: page;
}
.ai-toggle {
  position: relative; /* above a session page's header image */
  display: flex; align-items: center; gap: 5px;
  background: none; border: none;
  padding: 4px; color: var(--text-muted); font-size: 11px; cursor: pointer;
  font-family: var(--font-display);
  letter-spacing: 0.5px;
  transition: color var(--transition-fast);
}
.ai-toggle:hover { color: var(--accent); }
.ai-toggle.active { color: var(--accent); }
</style>
