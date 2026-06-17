<script setup lang="ts">
import { MessageSquare, Plus, ChevronDown, Send, Trash2 } from '@lucide/vue'
import { marked } from 'marked'

marked.setOptions({ breaks: true, gfm: true })

function renderMarkdown(text: string): string {
  return marked.parse(text) as string
}

const {
  state,
  loadConversations,
  createConversation,
  switchConversation,
  deleteConversation,
  sendMessage,
} = useAiChat()

const messageInput = ref('')
const switcherOpen = ref(false)
const messagesContainer = ref<HTMLElement>()

await loadConversations()

async function handleSend(templateId?: string) {
  const msg = messageInput.value.trim()
  if (!msg) return
  messageInput.value = ''
  await sendMessage(msg, templateId)
}

async function handleNewConversation() {
  const label = prompt('Conversation name:')
  if (!label) return
  await createConversation(label)
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    handleSend()
  }
}

const activeConvoLabel = computed(() => {
  const convo = state.value.conversations.find(c => c.id === state.value.activeConversationId)
  return convo?.label ?? 'No conversation'
})

function scrollToBottom() {
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight
    }
  })
}

watch(() => state.value.messages.length, scrollToBottom)
watch(() => state.value.needsScroll, (v) => {
  if (v) {
    scrollToBottom()
    state.value.needsScroll = false
  }
})

function confirmDeleteConversation(id: number, label: string) {
  if (confirm(`Delete conversation "${label}"?`)) {
    deleteConversation(id)
    switcherOpen.value = false
  }
}

const templates = [
  { id: 'generate-npc', label: 'Generate NPC', icon: '*' },
  { id: 'flesh-out-entity', label: 'Flesh Out', icon: '+' },
  { id: 'generate-scene', label: 'Scene', icon: '#' },
]
</script>

<template>
  <Transition name="slide-chat">
    <aside v-if="state.isOpen" class="chat-panel">
      <div class="chat-header">
        <MessageSquare :size="16" class="chat-header-icon" />
        <span class="chat-header-title">AI Assistant</span>
        <button class="convo-switcher" @click="switcherOpen = !switcherOpen">
          {{ activeConvoLabel }}
          <ChevronDown :size="12" />
        </button>
        <button class="new-convo-btn" title="New conversation" @click="handleNewConversation">
          <Plus :size="14" />
        </button>
      </div>

      <div v-if="switcherOpen" class="convo-dropdown">
        <div
          v-for="c in state.conversations"
          :key="c.id"
          class="convo-row"
          :class="{ active: c.id === state.activeConversationId }"
        >
          <button
            class="convo-option"
            :class="{ active: c.id === state.activeConversationId }"
            @click="switchConversation(c.id); switcherOpen = false"
          >
            {{ c.label }}
          </button>
          <button
            class="convo-delete"
            title="Delete conversation"
            @click.stop="confirmDeleteConversation(c.id, c.label)"
          >
            <Trash2 :size="12" />
          </button>
        </div>
      </div>

      <div ref="messagesContainer" class="chat-messages">
        <div v-if="!state.activeConversationId" class="chat-empty">
          Start a new conversation to chat with the AI assistant.
        </div>

        <template v-for="msg in state.messages" :key="msg.id">
          <div v-if="msg.role === 'user'" class="msg msg-user">
            <div class="msg-bubble msg-bubble-user">{{ msg.content }}</div>
          </div>

          <div v-else-if="msg.role === 'assistant'" class="msg msg-assistant">
            <div class="msg-label">Claude</div>
            <div class="msg-bubble msg-bubble-assistant markdown-body" v-html="renderMarkdown(msg.content)" />
          </div>

          <div v-else-if="msg.role === 'tool'" class="msg msg-tool">
            <div class="tool-indicator">
              <span class="tool-icon">~</span>
              {{ msg.content }}
            </div>
          </div>

          <div v-else-if="msg.role === 'proposal'" class="msg msg-proposal">
            <AiProposalCard :proposal-id="msg.proposalId!" />
          </div>

          <div v-else-if="msg.role === 'error'" class="msg msg-error">
            <div class="msg-bubble msg-bubble-error">{{ msg.content }}</div>
          </div>
        </template>

        <div v-if="state.isStreaming" class="streaming-indicator">
          <span class="dot" /><span class="dot" /><span class="dot" />
          <span class="streaming-label">Claude is thinking...</span>
        </div>
      </div>

      <div v-if="state.activeConversationId" class="chat-input-area">
        <div class="quick-actions">
          <button
            v-for="tpl in templates"
            :key="tpl.id"
            class="quick-action"
            @click="handleSend(tpl.id)"
          >
            {{ tpl.icon }} {{ tpl.label }}
          </button>
        </div>
        <div class="chat-input-row">
          <textarea
            v-model="messageInput"
            class="chat-input"
            placeholder="Ask Claude anything..."
            rows="1"
            @keydown="handleKeydown"
          />
          <button class="send-btn" :disabled="!messageInput.trim() || state.isStreaming" @click="handleSend()">
            <Send :size="16" />
          </button>
        </div>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.chat-panel {
  width: 680px; background: var(--bg-secondary);
  border-left: 1px solid var(--border);
  box-shadow: -4px 0 20px rgba(0, 0, 0, 0.3);
  display: flex; flex-direction: column; flex-shrink: 0; height: 100vh;
}
.slide-chat-enter-active, .slide-chat-leave-active { transition: width var(--transition-base) ease-out, opacity var(--transition-base) ease-out; }
.slide-chat-enter-from, .slide-chat-leave-to { width: 0; opacity: 0; }

.chat-header {
  padding: 14px 18px; border-bottom: 1px solid var(--border);
  display: flex; align-items: center; gap: 10px; flex-shrink: 0;
}
.chat-header-icon { color: var(--accent); }
.chat-header-title { font-weight: 600; font-size: 14px; flex: 1; }
.convo-switcher {
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: var(--radius-md);
  padding: 5px 10px; color: var(--text-secondary); font-size: 12px;
  cursor: pointer; display: flex; align-items: center; gap: 6px;
  transition: border-color var(--transition-fast);
}
.convo-switcher:hover { border-color: var(--accent); }
.new-convo-btn {
  background: none; border: 1px solid var(--border); border-radius: var(--radius-md);
  color: var(--text-secondary); padding: 5px 8px; cursor: pointer; display: flex; align-items: center;
  transition: border-color var(--transition-fast), color var(--transition-fast);
}
.new-convo-btn:hover { border-color: var(--accent); color: var(--accent); }

.convo-dropdown {
  border-bottom: 1px solid var(--border); background: var(--bg-tertiary);
  max-height: 200px; overflow-y: auto;
}
.convo-row {
  display: flex; align-items: center;
}
.convo-row:hover { background: var(--bg-secondary); }
.convo-option {
  flex: 1; padding: 8px 16px; font-size: 12px;
  color: var(--text-secondary); background: none; border: none; text-align: left; cursor: pointer;
  transition: color var(--transition-fast);
}
.convo-row:hover .convo-option { color: var(--text-primary); }
.convo-option.active { color: var(--accent); font-weight: 600; }
.convo-delete {
  background: none; border: none; color: var(--text-muted); padding: 6px 10px;
  cursor: pointer; display: flex; align-items: center; opacity: 0;
  transition: color var(--transition-fast), opacity var(--transition-fast);
}
.convo-row:hover .convo-delete { opacity: 1; }
.convo-delete:hover { color: var(--red); }

.chat-messages { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 14px; }
.chat-empty { color: var(--text-muted); font-size: 13px; text-align: center; margin-top: 40px; }

.msg-user { align-self: flex-end; max-width: 85%; }
.msg-assistant { align-self: flex-start; max-width: 90%; }
.msg-tool { align-self: flex-start; max-width: 90%; }
.msg-proposal { align-self: flex-start; width: 100%; }
.msg-error { align-self: flex-start; max-width: 90%; }

.msg-bubble {
  border-radius: var(--radius-xl); padding: 10px 14px; font-size: 13px; line-height: 1.6;
}
.msg-bubble-user {
  background: var(--accent-bg); border: 1px solid var(--accent-border);
  border-radius: var(--radius-xl) var(--radius-xl) var(--radius-sm) var(--radius-xl);
}
.msg-bubble-assistant {
  background: var(--bg-tertiary); border: 1px solid var(--border);
  border-radius: var(--radius-xl) var(--radius-xl) var(--radius-xl) var(--radius-sm);
}
.msg-label {
  color: var(--accent); font-size: 11px; font-weight: 600;
  margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px;
}

.tool-indicator {
  display: flex; align-items: center; gap: 8px; padding: 6px 12px;
  background: var(--bg-primary); border: 1px solid var(--border);
  border-radius: 8px; font-size: 12px; color: var(--text-muted);
}
.tool-icon { color: var(--accent); }

.msg-bubble-error {
  background: var(--red-bg); border: 1px solid var(--red);
  border-radius: 12px 12px 12px 4px; color: var(--red);
  font-size: 12px; padding: 10px 14px; line-height: 1.6;
}
.streaming-indicator {
  display: flex; gap: 6px; align-items: center; align-self: flex-start;
  padding: 10px 14px; background: var(--bg-tertiary); border: 1px solid var(--border);
  border-radius: 12px;
}
.streaming-label { font-size: 12px; color: var(--text-muted); margin-left: 4px; }
.dot {
  width: 6px; height: 6px; border-radius: 50%; background: var(--text-muted);
  animation: blink 1.4s infinite;
}
.dot:nth-child(2) { animation-delay: 0.2s; }
.dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes blink { 0%, 80%, 100% { opacity: 0.3; } 40% { opacity: 1; } }

.chat-input-area { border-top: 1px solid var(--border); padding: 12px 16px; flex-shrink: 0; }
.quick-actions { display: flex; gap: 6px; margin-bottom: 10px; flex-wrap: wrap; }
.quick-action {
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: 16px;
  padding: 5px 12px; font-size: 11px; color: var(--text-secondary);
  cursor: pointer; white-space: nowrap;
  transition: border-color var(--transition-fast), color var(--transition-fast);
}
.quick-action:hover { border-color: var(--accent); color: var(--accent); }
.chat-input-row { display: flex; gap: 8px; align-items: flex-end; }
.chat-input {
  flex: 1; background: var(--bg-tertiary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 10px 14px; color: var(--text-primary);
  font-size: 13px; resize: none; min-height: 40px; max-height: 120px;
}
.chat-input:focus { border-color: var(--accent); outline: none; box-shadow: 0 0 0 2px rgba(42, 181, 160, 0.15); }
.chat-input::placeholder { color: var(--text-muted); }
.send-btn {
  background: var(--accent); border: none; border-radius: var(--radius-lg);
  width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;
  color: var(--bg-primary); cursor: pointer; flex-shrink: 0;
  transition: filter var(--transition-fast), opacity var(--transition-fast);
}
.send-btn:hover { filter: brightness(1.15); }
.send-btn:disabled { opacity: 0.4; cursor: default; filter: none; }

.markdown-body :deep(p) { margin: 0 0 8px; }
.markdown-body :deep(p:last-child) { margin-bottom: 0; }
.markdown-body :deep(strong) { color: var(--text-primary); font-weight: 600; }
.markdown-body :deep(em) { color: var(--text-secondary); }
.markdown-body :deep(h1),
.markdown-body :deep(h2),
.markdown-body :deep(h3),
.markdown-body :deep(h4) {
  margin: 12px 0 6px; font-size: 13px; font-weight: 700; color: var(--accent);
}
.markdown-body :deep(h3) { font-size: 12px; }
.markdown-body :deep(ul), .markdown-body :deep(ol) {
  margin: 4px 0 8px; padding-left: 20px;
}
.markdown-body :deep(li) { margin-bottom: 4px; }
.markdown-body :deep(li::marker) { color: var(--text-muted); }
.markdown-body :deep(code) {
  background: var(--bg-primary); padding: 1px 5px; border-radius: 3px;
  font-size: 12px; color: var(--accent);
}
.markdown-body :deep(pre) {
  background: var(--bg-primary); padding: 10px 12px; border-radius: 6px;
  margin: 8px 0; overflow-x: auto;
}
.markdown-body :deep(pre code) { background: none; padding: 0; }
.markdown-body :deep(hr) {
  border: none; border-top: 1px solid var(--border); margin: 12px 0;
}
.markdown-body :deep(blockquote) {
  border-left: 3px solid var(--accent); margin: 8px 0; padding: 4px 12px;
  color: var(--text-secondary); font-style: italic;
}
</style>
