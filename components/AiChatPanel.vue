<script setup lang="ts">
import { MessageSquare, Plus, ChevronDown, Send, Trash2, Paperclip, X, Link, FileText, FileSpreadsheet } from '@lucide/vue'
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

const pendingFile = ref<File | null>(null)
const pendingFileUrl = ref<string | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const brokenImages = ref(new Set<string>())

await loadConversations()

function isImageFile(file: File): boolean {
  return file.type.startsWith('image/')
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function onFileSelect(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  pendingFile.value = file
  pendingFileUrl.value = isImageFile(file) ? URL.createObjectURL(file) : null
  input.value = ''
}

function clearPendingFile() {
  if (pendingFileUrl.value) URL.revokeObjectURL(pendingFileUrl.value)
  pendingFile.value = null
  pendingFileUrl.value = null
}

function onImageError(imageId: string) {
  brokenImages.value.add(imageId)
}

async function handleSend(templateId?: string) {
  const msg = messageInput.value.trim()
  if (!msg && !pendingFile.value) return
  const file = pendingFile.value
  clearPendingFile()
  messageInput.value = ''
  await sendMessage(msg, templateId, file || undefined)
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

const attachingImageId = ref<string | null>(null)
const attachingImageFilename = ref<string | null>(null)
const entitySearchQuery = ref('')
const entitySearchResults = ref<Array<{ entityType: string; slug: string; data: { name: string } }>>([])
const showEntityPicker = ref(false)

async function searchEntities(query: string) {
  if (!query.trim()) {
    entitySearchResults.value = []
    return
  }
  entitySearchResults.value = await $fetch('/api/vault/search', { params: { q: query } })
}

async function attachImageToEntity(imageId: string, entityType: string, slug: string, originalFilename: string) {
  const ext = originalFilename.includes('.') ? originalFilename.split('.').pop() : 'png'
  await $fetch(`/api/vault/entities/${entityType}/${slug}/attach-image`, {
    method: 'POST',
    body: { uploadId: imageId, filename: `image-${Date.now()}.${ext}` },
  })
  showEntityPicker.value = false
  attachingImageId.value = null
  attachingImageFilename.value = null
  entitySearchQuery.value = ''
  entitySearchResults.value = []
}

function openEntityPicker(imageId: string, filename: string) {
  attachingImageId.value = imageId
  attachingImageFilename.value = filename
  showEntityPicker.value = true
}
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
            <div class="msg-bubble msg-bubble-user">
              <div v-if="msg.attachments?.length" class="message-attachments">
                <template v-for="att in msg.attachments" :key="att.id">
                  <template v-if="att.type === 'image'">
                    <a v-if="!brokenImages.has(att.id)" :href="att.url" target="_blank" class="message-image">
                      <img :src="att.url" :alt="att.filename" @error="onImageError(att.id)" />
                    </a>
                    <div v-else class="image-expired">Image expired</div>
                  </template>
                  <div v-else class="file-chip">
                    <FileText v-if="att.type === 'pdf'" :size="14" class="file-chip-icon" />
                    <FileSpreadsheet v-else-if="att.filename.endsWith('.csv')" :size="14" class="file-chip-icon" />
                    <FileText v-else :size="14" class="file-chip-icon" />
                    <span class="file-chip-name">{{ att.filename }}</span>
                  </div>
                </template>
              </div>
              {{ msg.content }}
            </div>
            <button
              v-if="msg.attachments?.some(a => a.type === 'image' && !brokenImages.has(a.id))"
              class="attach-button"
              @click="openEntityPicker(msg.attachments!.find(a => a.type === 'image')!.id, msg.attachments!.find(a => a.type === 'image')!.filename)"
            >
              <Link :size="14" />
              Attach to entity
            </button>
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
        <input
          ref="fileInputRef"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown,text/csv,.txt,.md,.csv,.pdf"
          style="display: none"
          @change="onFileSelect"
        />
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
        <div v-if="pendingFile" class="file-preview">
          <template v-if="pendingFileUrl">
            <img :src="pendingFileUrl" alt="Upload preview" class="file-preview-image" />
          </template>
          <template v-else>
            <div class="file-chip file-chip-preview">
              <FileText :size="14" class="file-chip-icon" />
              <span class="file-chip-name">{{ pendingFile.name }}</span>
              <span class="file-chip-size">{{ formatFileSize(pendingFile.size) }}</span>
            </div>
          </template>
          <button class="file-preview-remove" @click="clearPendingFile">
            <X :size="14" />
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
          <button
            class="attach-file-button"
            :disabled="state.isStreaming"
            title="Attach file"
            @click="fileInputRef?.click()"
          >
            <Paperclip :size="18" />
          </button>
          <button class="send-btn" :disabled="(!messageInput.trim() && !pendingFile) || state.isStreaming" @click="handleSend()">
            <Send :size="16" />
          </button>
        </div>
      </div>
    </aside>
  </Transition>

  <div v-if="showEntityPicker" class="entity-picker-overlay" @click.self="showEntityPicker = false">
    <div class="entity-picker">
      <h4>Attach image to entity</h4>
      <input
        v-model="entitySearchQuery"
        class="entity-search-input"
        placeholder="Search entities..."
        @input="searchEntities(entitySearchQuery)"
      />
      <div class="entity-search-results">
        <button
          v-for="entity in entitySearchResults"
          :key="`${entity.entityType}-${entity.slug}`"
          class="entity-result"
          @click="attachImageToEntity(attachingImageId!, entity.entityType, entity.slug, attachingImageFilename!)"
        >
          <span class="entity-type-badge">{{ entity.entityType }}</span>
          {{ entity.data.name }}
        </button>
        <div v-if="entitySearchQuery && !entitySearchResults.length" class="no-results">
          No entities found
        </div>
      </div>
    </div>
  </div>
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

.file-preview {
  position: relative;
  display: inline-flex;
  align-items: flex-start;
  margin-bottom: 8px;
}
.file-preview-image {
  max-height: 80px;
  border-radius: 6px;
  border: 1px solid var(--border);
}
.file-preview-remove {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  color: var(--text-secondary);
}
.file-preview-remove:hover {
  background: var(--red-bg);
  color: var(--red);
}
.attach-file-button {
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 4px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
}
.attach-file-button:hover:not(:disabled) {
  color: var(--text-primary);
  background: var(--bg-tertiary);
}
.attach-file-button:disabled {
  opacity: 0.4;
  cursor: default;
}
.message-attachments {
  margin-bottom: 6px;
}
.message-image img {
  max-width: 100%;
  max-height: 200px;
  border-radius: 6px;
  cursor: pointer;
}
.message-image img:hover {
  opacity: 0.9;
}
.image-expired {
  padding: 12px 16px;
  border-radius: 6px;
  background: var(--bg-primary);
  color: var(--text-muted);
  font-size: 0.85em;
  font-style: italic;
}
.file-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 12px;
}
.file-chip-preview {
  padding: 8px 12px;
}
.file-chip-icon {
  color: var(--accent);
  flex-shrink: 0;
}
.file-chip-name {
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 200px;
}
.file-chip-size {
  color: var(--text-muted);
  flex-shrink: 0;
}
.attach-button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 0.8em;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 4px;
  margin-top: 4px;
  align-self: flex-end;
}
.attach-button:hover {
  color: var(--text-primary);
  background: var(--bg-tertiary);
}
</style>

<style>
.entity-picker-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}
.entity-picker {
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 16px;
  width: 340px;
  max-height: 400px;
  display: flex;
  flex-direction: column;
}
.entity-picker h4 {
  margin: 0 0 12px;
  color: var(--text-primary);
}
.entity-search-input {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-size: 0.9em;
  margin-bottom: 8px;
  box-sizing: border-box;
}
.entity-search-results {
  overflow-y: auto;
  flex: 1;
}
.entity-result {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  background: none;
  border: none;
  border-radius: 4px;
  color: var(--text-primary);
  cursor: pointer;
  text-align: left;
  font-size: 0.9em;
}
.entity-result:hover {
  background: var(--bg-tertiary);
}
.entity-type-badge {
  font-size: 0.75em;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--accent-bg);
  color: var(--accent);
  text-transform: uppercase;
  font-weight: 600;
}
.no-results {
  padding: 12px;
  color: var(--text-muted);
  text-align: center;
  font-size: 0.85em;
}
</style>
