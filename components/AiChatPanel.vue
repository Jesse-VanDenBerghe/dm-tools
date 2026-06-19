<script setup lang="ts">
import { Feather, Plus, ChevronDown, Send, Trash2, Paperclip, X, Link, FileText, FileSpreadsheet } from '@lucide/vue'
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

async function handleSend() {
  const msg = messageInput.value.trim()
  if (!msg && !pendingFile.value) return
  const file = pendingFile.value
  clearPendingFile()
  messageInput.value = ''
  await sendMessage(msg, undefined, file || undefined)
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
        <div class="header-center">
          <Feather :size="12" class="header-icon" />
          <span class="header-label">Quill</span>
          <button class="convo-switcher" @click="switcherOpen = !switcherOpen">
            {{ activeConvoLabel }}
            <ChevronDown :size="10" class="convo-chevron" />
          </button>
        </div>
        <button class="new-convo-btn" title="New conversation" @click="handleNewConversation">
          <Plus :size="12" /> New
        </button>
        <div class="header-divider" />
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
          Start a new conversation to chat with Quill.
        </div>

        <template v-for="(msg, idx) in state.messages" :key="msg.id">
          <!-- Speaker change divider -->
          <div
            v-if="idx > 0
              && state.messages[idx - 1].role !== msg.role
              && msg.role !== 'tool'
              && state.messages[idx - 1].role !== 'tool'"
            class="speaker-divider"
          />

          <div v-if="msg.role === 'user'" class="msg msg-user">
            <div class="msg-label-user">You</div>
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
            <div class="msg-content">{{ msg.content }}</div>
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
            <div class="msg-label">Quill</div>
            <div class="msg-content markdown-body" v-html="renderMarkdown(msg.content)" />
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
            <div class="msg-error-content">{{ msg.content }}</div>
          </div>
        </template>

        <div v-if="state.isStreaming" class="streaming-indicator">
          <span class="dot" /><span class="dot" /><span class="dot" />
          <span class="streaming-label">Quill is writing...</span>
        </div>
      </div>

      <div v-if="state.activeConversationId" class="chat-input-area">
        <div class="input-divider" />
        <input
          ref="fileInputRef"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown,text/csv,.txt,.md,.csv,.pdf"
          style="display: none"
          @change="onFileSelect"
        />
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
            placeholder="Ask Quill anything..."
            rows="1"
            @keydown="handleKeydown"
          />
          <button
            class="attach-file-button"
            :disabled="state.isStreaming"
            title="Attach file"
            @click="fileInputRef?.click()"
          >
            <Paperclip :size="16" />
          </button>
          <button class="send-btn" :disabled="(!messageInput.trim() && !pendingFile) || state.isStreaming" @click="handleSend()">
            <Send :size="15" />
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
  background: var(--bg-primary);
  border-left: none;
  box-shadow: -4px 0 20px rgba(0, 0, 0, 0.3);
  display: flex; flex-direction: column; height: 100vh;
  overflow: hidden;
  position: relative;
}
.chat-panel::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  width: 1px;
  background: linear-gradient(180deg, rgba(208, 152, 92, 0.35), rgba(208, 152, 92, 0.08) 70%, transparent);
  pointer-events: none;
  z-index: 1;
}
.slide-chat-enter-active, .slide-chat-leave-active { transition: flex var(--transition-base) ease-out, opacity var(--transition-base) ease-out, min-width var(--transition-base) ease-out; }
.slide-chat-enter-from, .slide-chat-leave-to { flex: 0; min-width: 0; opacity: 0; }

.chat-header {
  padding: 14px 20px; position: relative;
  text-align: center;
}
.header-center {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
}
.header-icon { color: var(--accent); margin-bottom: 2px; }
.header-label {
  font-family: var(--font-display);
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 3px; color: var(--accent);
}
.convo-switcher {
  background: none; border: none; padding: 0;
  color: var(--text-primary); font-size: 14px;
  font-family: var(--font-display);
  cursor: pointer; display: inline-flex;
  align-items: center; gap: 4px;
  transition: color var(--transition-fast);
}
.convo-switcher:hover { color: var(--accent); }
.convo-chevron { color: var(--text-muted); }
.new-convo-btn {
  position: absolute; right: 16px; top: 14px;
  background: none; border: none;
  color: var(--text-muted); font-size: 11px;
  cursor: pointer; display: inline-flex;
  align-items: center; gap: 3px;
  transition: color var(--transition-fast);
}
.new-convo-btn:hover { color: var(--accent); }
.header-divider {
  position: absolute; bottom: 0;
  left: 10%; right: 10%;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.35), transparent);
}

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
  font-family: var(--font-display);
  transition: color var(--transition-fast);
}
.convo-row:hover .convo-option { color: var(--text-primary); }
.convo-option.active { color: var(--accent); }
.convo-delete {
  background: none; border: none; color: var(--text-muted); padding: 6px 10px;
  cursor: pointer; display: flex; align-items: center; opacity: 0;
  transition: color var(--transition-fast), opacity var(--transition-fast);
}
.convo-row:hover .convo-delete { opacity: 1; }
.convo-delete:hover { color: var(--red); }

.chat-messages { flex: 1; overflow-y: auto; padding: 16px 20px; display: flex; flex-direction: column; gap: 14px; }
.chat-empty {
  color: var(--text-muted); font-size: 13px; text-align: center; margin-top: 40px;
  font-family: var(--font-display);
}

/* Speaker divider */
.speaker-divider {
  height: 1px; margin: 2px 0;
  background: linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.15), transparent);
}

/* Messages */
.msg-user { text-align: right; }
.msg-assistant { text-align: left; }
.msg-tool { text-align: left; }
.msg-proposal { width: 100%; }
.msg-error { text-align: left; }

.msg-label {
  font-family: var(--font-display);
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 1.5px; color: var(--accent);
  margin-bottom: 6px;
}
.msg-label-user {
  font-family: var(--font-display);
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 1.5px; color: var(--text-muted);
  margin-bottom: 6px;
}
.msg-content {
  font-size: 12px; line-height: 1.8;
  color: var(--text-secondary);
}
.msg-user .msg-content { color: var(--text-primary); }

.tool-indicator {
  display: flex; align-items: center; gap: 6px;
  font-size: 10px; color: var(--text-muted);
}
.tool-icon { color: var(--accent); }

.msg-error-content {
  background: var(--red-bg); color: var(--red);
  font-size: 12px; padding: 10px 14px; line-height: 1.6;
  border-radius: 6px;
}

.streaming-indicator {
  display: flex; gap: 5px; align-items: center;
}
.streaming-label {
  font-family: var(--font-display);
  font-size: 11px; color: var(--text-muted); margin-left: 4px;
}
.dot {
  width: 5px; height: 5px; border-radius: 50%; background: var(--accent);
  animation: blink 1.4s infinite;
}
.dot:nth-child(2) { animation-delay: 0.2s; }
.dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes blink { 0%, 80%, 100% { opacity: 0.2; } 40% { opacity: 0.8; } }

.chat-input-area { padding: 12px 16px; flex-shrink: 0; position: relative; }
.input-divider {
  position: absolute; top: 0; left: 0; right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 60%);
}
.chat-input-row { display: flex; gap: 8px; align-items: flex-end; }
.chat-input {
  flex: 1; background: transparent;
  border: 1px solid rgba(208, 152, 92, 0.15);
  border-radius: 8px; padding: 10px 14px; color: var(--text-primary);
  font-size: 12px; resize: none; min-height: 36px; max-height: 120px;
  font-family: inherit;
}
.chat-input:focus {
  border-color: var(--accent); outline: none;
  box-shadow: 0 0 0 2px rgba(208, 152, 92, 0.1);
}
.chat-input::placeholder { color: var(--text-muted); }
.send-btn {
  background: var(--accent); border: none; border-radius: 8px;
  width: 36px; height: 36px; display: flex; align-items: center; justify-content: center;
  color: var(--bg-primary); cursor: pointer; flex-shrink: 0;
  transition: background var(--transition-fast), opacity var(--transition-fast);
}
.send-btn:hover { background: var(--accent-hover); }
.send-btn:disabled { opacity: 0.4; cursor: default; }

.markdown-body :deep(p) { margin: 0 0 8px; }
.markdown-body :deep(p:last-child) { margin-bottom: 0; }
.markdown-body :deep(strong) { color: var(--text-primary); }
.markdown-body :deep(em) { color: var(--text-secondary); }
.markdown-body :deep(h2) {
  font-family: var(--font-display);
  font-size: 14px; font-weight: 400;
  color: var(--accent);
  margin: 18px 0 8px;
  padding-bottom: 6px;
  position: relative;
}
.markdown-body :deep(h2)::after {
  content: '';
  position: absolute; bottom: 0; left: 0; right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 50%);
}
.markdown-body :deep(h3) {
  font-family: var(--font-display);
  font-size: 13px; font-weight: 400;
  color: var(--accent); opacity: 0.8;
  margin: 14px 0 6px;
}
.markdown-body :deep(h4) {
  font-size: 12px; font-weight: 600;
  color: var(--text-primary);
  margin: 12px 0 4px;
}
.markdown-body :deep(blockquote) {
  border-left: 2px solid rgba(208, 152, 92, 0.3);
  margin: 8px 0; padding: 3px 12px;
  color: var(--text-secondary); font-style: italic;
}
.markdown-body :deep(ul), .markdown-body :deep(ol) {
  margin: 4px 0 8px; padding-left: 18px;
}
.markdown-body :deep(li) { margin-bottom: 3px; }
.markdown-body :deep(li::marker) { color: var(--text-muted); }
.markdown-body :deep(code) {
  background: var(--bg-primary); padding: 1px 5px; border-radius: 3px;
  font-size: 11px; color: var(--accent);
}
.markdown-body :deep(pre) {
  background: var(--bg-primary); padding: 10px 12px; border-radius: 6px;
  margin: 8px 0; overflow-x: auto;
}
.markdown-body :deep(pre code) { background: none; padding: 0; }
.markdown-body :deep(hr) {
  border: none; border-top: 1px solid var(--border); margin: 12px 0;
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
  background: none; border: none;
  color: var(--text-muted); cursor: pointer;
  padding: 4px; border-radius: var(--radius-md);
  display: flex; align-items: center;
  transition: color var(--transition-fast);
}
.attach-file-button:hover:not(:disabled) { color: var(--accent); }
.attach-file-button:disabled { opacity: 0.4; cursor: default; }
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
