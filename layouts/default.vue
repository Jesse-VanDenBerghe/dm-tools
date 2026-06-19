<template>
  <div class="app-layout" :class="layoutClass">
    <AppSidebar />
    <main class="app-main">
      <div class="app-topbar">
        <div id="page-title" class="topbar-title"></div>
        <button class="ai-toggle" :class="{ active: aiChat.state.value.isOpen }" @click="aiChat.toggle()">
          <Feather :size="16" />
          <span v-if="!aiChat.state.value.isOpen">AI</span>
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
  </div>
</template>

<script setup lang="ts">
import { Feather } from '@lucide/vue'
const aiChat = useAiChat()
const slideOver = useSlideOver()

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

.app-layout :deep(.chat-panel) { flex: 35; min-width: 350px; }
.panels-both :deep(.chat-panel) { flex: 30; }

.app-layout :deep(.slideover) { flex: 35; min-width: 350px; }
.panels-both :deep(.slideover) { flex: 30; }
.app-topbar {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 18px 20px;
  border-bottom: none;
  flex-shrink: 0;
  background: var(--bg-primary);
  position: relative;
}
.topbar-title {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
}
.app-topbar::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.35), transparent 45%, transparent 55%, rgba(208, 152, 92, 0.35));
}
.app-content {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  min-width: 0;
}
.ai-toggle {
  position: absolute;
  right: 20px;
  top: 50%;
  transform: translateY(-50%);
  display: flex; align-items: center; gap: 6px;
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: var(--radius-md);
  padding: 6px 12px; color: var(--text-secondary); font-size: 12px; cursor: pointer;
  transition: border-color var(--transition-fast), color var(--transition-fast), background var(--transition-fast);
}
.ai-toggle:hover { border-color: var(--accent); color: var(--accent); }
.ai-toggle.active { border-color: var(--accent); color: var(--accent); background: var(--accent-bg); }
</style>
