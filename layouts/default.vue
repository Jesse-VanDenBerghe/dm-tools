<template>
  <div class="app-layout">
    <AppSidebar />
    <main class="app-main">
      <div class="app-topbar">
        <button class="ai-toggle" :class="{ active: aiChat.state.value.isOpen }" @click="aiChat.toggle()">
          <MessageSquare :size="16" />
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
import { MessageSquare } from '@lucide/vue'
const aiChat = useAiChat()
</script>

<style scoped>
.app-layout {
  display: flex;
  height: 100vh;
  overflow: hidden;
}
.app-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.app-topbar {
  display: flex;
  justify-content: flex-end;
  padding: 8px 16px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.app-content {
  flex: 1;
  overflow-y: auto;
}
.ai-toggle {
  display: flex; align-items: center; gap: 6px;
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: 6px;
  padding: 6px 12px; color: var(--text-secondary); font-size: 12px; cursor: pointer;
}
.ai-toggle:hover { border-color: var(--accent); color: var(--accent); }
.ai-toggle.active { border-color: var(--accent); color: var(--accent); background: var(--accent-bg); }
</style>
