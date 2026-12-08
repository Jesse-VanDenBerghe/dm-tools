<script setup lang="ts">
import { Feather, Plus, ChevronDown, Send, Trash2, Paperclip, X, Link, FileText, FileSpreadsheet, ArrowDown } from '@lucide/vue'
import { Marked } from 'marked'
import { markdownTableRenderer } from '~/utils/markdown'
import { parseActiveEntityRoute } from '~/utils/activeEntityRoute'
import { beatChangeFromToolArgs, isBeatChangeTool } from '~/utils/beatChange'
import type { EntitySearchResult } from '~/types/entities'

const md = new Marked({ breaks: true, gfm: true, renderer: markdownTableRenderer })

function renderMarkdown(text: string): string {
  return md.parse(text) as string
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
const messagesInner = ref<HTMLElement>()
const isNearBottom = ref(true)
const pinnedToBottom = ref(true)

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

// @ opens the entity picker, as in the run timeline; picked entities go along with the message
type Mention = { entityType: string; entitySlug: string; name: string }
const inputRef = ref<HTMLTextAreaElement | null>(null)
const mentionPickerVisible = ref(false)
const mentions = ref<Mention[]>([])
let mentionAt = 0

function openMentionPicker() {
  mentionAt = inputRef.value?.selectionStart ?? messageInput.value.length
  mentionPickerVisible.value = true
}

function closeMentionPicker() {
  mentionPickerVisible.value = false
  nextTick(() => inputRef.value?.focus())
}

function selectMention(entity: Mention) {
  const text = `@${entity.name} `
  messageInput.value = messageInput.value.slice(0, mentionAt) + text + messageInput.value.slice(mentionAt)
  if (!mentions.value.some(m => m.entityType === entity.entityType && m.entitySlug === entity.entitySlug)) mentions.value.push(entity)
  mentionPickerVisible.value = false
  nextTick(() => {
    inputRef.value?.focus()
    inputRef.value?.setSelectionRange(mentionAt + text.length, mentionAt + text.length)
  })
}

const route = useRoute()
const activeEntity = computed(() => parseActiveEntityRoute(route.path))
const dismissedContextKey = ref<string | null>(null)

watch(activeEntity, (next, prev) => {
  const nextKey = next ? `${next.entityType}/${next.entitySlug}` : null
  const prevKey = prev ? `${prev.entityType}/${prev.entitySlug}` : null
  if (nextKey !== prevKey) dismissedContextKey.value = null
})

const attachedActiveEntity = computed(() => {
  const current = activeEntity.value
  if (!current) return null
  const key = `${current.entityType}/${current.entitySlug}`
  if (dismissedContextKey.value === key) return null
  if (mentions.value.some(m => m.entityType === current.entityType && m.entitySlug === current.entitySlug)) {
    return null
  }
  return current
})

function dismissActiveContext() {
  if (!activeEntity.value) return
  dismissedContextKey.value = `${activeEntity.value.entityType}/${activeEntity.value.entitySlug}`
}

async function handleSend() {
  const msg = messageInput.value.trim()
  if (!msg && !pendingFile.value) return
  const file = pendingFile.value
  // a mention deleted from the text before sending is dropped
  const sent = mentions.value.filter(m => msg.includes(`@${m.name}`))
  const active = attachedActiveEntity.value
  clearPendingFile()
  messageInput.value = ''
  mentions.value = []
  if (active) {
    await sendMessage(msg, undefined, file || undefined, sent, active)
  } else {
    await sendMessage(msg, undefined, file || undefined, sent)
  }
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
  } else if (e.key === '@') {
    e.preventDefault()
    openMentionPicker()
  }
}

const activeConvoLabel = computed(() => {
  const convo = state.value.conversations.find(c => c.id === state.value.activeConversationId)
  return convo?.label ?? 'No conversation'
})

function computeNearBottom(el: HTMLElement): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= 48
}

function onMessagesScroll() {
  const el = messagesContainer.value
  if (!el) return
  const near = computeNearBottom(el)
  isNearBottom.value = near
  pinnedToBottom.value = near
}

function applyScrollToBottom(behavior: 'auto' | 'smooth' = 'auto') {
  const el = messagesContainer.value
  if (!el) return
  if (behavior === 'smooth' && typeof el.scrollTo === 'function') {
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  } else {
    el.scrollTop = el.scrollHeight
  }
}

function scrollToBottom(behavior: 'auto' | 'smooth' = 'auto') {
  pinnedToBottom.value = true
  isNearBottom.value = true
  nextTick(() => applyScrollToBottom(behavior))
}

let innerObserver: ResizeObserver | undefined
watch(messagesInner, (el) => {
  innerObserver?.disconnect()
  innerObserver = undefined
  if (!el || typeof ResizeObserver === 'undefined') return
  innerObserver = new ResizeObserver(() => {
    if (pinnedToBottom.value) {
      applyScrollToBottom('auto')
    } else if (messagesContainer.value) {
      isNearBottom.value = computeNearBottom(messagesContainer.value)
    }
  })
  innerObserver.observe(el)
}, { immediate: true })
onBeforeUnmount(() => innerObserver?.disconnect())

watch(messagesContainer, (el) => {
  if (!el) return
  scrollToBottom()
  state.value.needsScroll = false
}, { immediate: true })

watch(() => state.value.activeConversationId, () => {
  pinnedToBottom.value = true
  scrollToBottom()
})

watch(() => state.value.messages.length, () => {
  if (pinnedToBottom.value) scrollToBottom()
})

watch(() => state.value.needsScroll, (v) => {
  if (v && messagesContainer.value) {
    scrollToBottom()
    state.value.needsScroll = false
  }
}, { immediate: true })

function confirmDeleteConversation(id: number, label: string) {
  if (confirm(`Delete conversation "${label}"?`)) {
    deleteConversation(id)
    switcherOpen.value = false
  }
}

const attachingImageId = ref<string | null>(null)
const attachingImageFilename = ref<string | null>(null)
const showEntityPicker = ref(false)

async function attachImageToEntity(imageId: string, entityType: string, slug: string, originalFilename: string) {
  const ext = originalFilename.includes('.') ? originalFilename.split('.').pop() : 'png'
  await $fetch(`/api/vault/entities/${entityType}/${slug}/attach-image`, {
    method: 'POST',
    body: { uploadId: imageId, filename: `image-${Date.now()}.${ext}` },
  })
  showEntityPicker.value = false
  attachingImageId.value = null
  attachingImageFilename.value = null
}

function selectImageEntity(entity: EntitySearchResult) {
  if (!attachingImageId.value || !attachingImageFilename.value) return
  return attachImageToEntity(
    attachingImageId.value,
    entity.entityType,
    entity.slug,
    attachingImageFilename.value,
  )
}

function openEntityPicker(imageId: string, filename: string) {
  attachingImageId.value = imageId
  attachingImageFilename.value = filename
  showEntityPicker.value = true
}

// "Using search_entities" x7 in a row reads as noise; show it once with a count.
// Scene beat/outcome tools render as visual cards instead: drop redundant tool lines when a rich beat_change card already exists in the same turn, or synthesize one from tool args on legacy/Claude history.
const displayMessages = computed(() => {
  const msgs = state.value.messages
  const turnCardScenes: Array<Set<string>> = []
  let currentSet = new Set<string>()
  for (const m of msgs) {
    if (m.role === 'user' || m.role === 'assistant' || m.role === 'error') {
      currentSet = new Set<string>()
    }
    if (m.role === 'beat_change' && m.beatChange?.sceneSlug) {
      currentSet.add(m.beatChange.sceneSlug)
    }
    turnCardScenes.push(currentSet)
  }

  const out: Array<(typeof msgs)[number] & { repeat?: number }> = []
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i]!
    if (m.role === 'tool' && isBeatChangeTool(m.tool)) {
      const slug = typeof m.args?.sceneSlug === 'string' ? m.args.sceneSlug : ''
      if (slug && turnCardScenes[i]!.has(slug)) continue
      const fallback = beatChangeFromToolArgs(m.tool, m.args)
      if (fallback) {
        out.push({ ...m, role: 'beat_change', content: '', beatChange: fallback })
        continue
      }
    }
    const prev = out.at(-1)
    if (m.role === 'tool' && prev?.role === 'tool' && prev.content === m.content) prev.repeat = (prev.repeat ?? 1) + 1
    else out.push(m.role === 'tool' ? { ...m } : m)
  }
  return out
})
</script>

<template>
  <Transition name="slide-chat">
    <aside v-if="state.isOpen" class="chat-panel">
      <div class="chat-header">
        <div class="header-center">
          <span class="ui-label ui-label-accent header-label"><Feather :size="11" /> Quill</span>
          <button class="convo-switcher" @click="switcherOpen = !switcherOpen">
            {{ activeConvoLabel }}
            <ChevronDown :size="10" class="convo-chevron" />
          </button>
        </div>
        <button class="ui-text-btn new-convo-btn" title="New conversation" @click="handleNewConversation">
          <Plus :size="12" /> New
        </button>
        <div class="header-divider" />
      </div>

      <div v-if="switcherOpen" class="convo-dropdown">
        <div
          v-for="c in state.conversations"
          :key="c.id"
          class="convo-row ui-divider"
          :class="{ active: c.id === state.activeConversationId }"
        >
          <button
            class="convo-option"
            :class="{ active: c.id === state.activeConversationId }"
            @click="switchConversation(c.id); switcherOpen = false"
          >
            <span class="convo-option-label">{{ c.label }}</span>
            <span v-if="c.provider" class="ui-chip convo-provider-chip">{{ c.provider }}</span>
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

      <div class="chat-messages-wrap">
        <div ref="messagesContainer" class="chat-messages" @scroll="onMessagesScroll">
          <div ref="messagesInner" class="chat-messages-inner">
            <div v-if="!state.activeConversationId" class="chat-empty">
              Start a new conversation to chat with Quill.
            </div>

            <template v-for="(msg, idx) in displayMessages" :key="msg.id">
              <!-- Speaker change divider -->
              <div
                v-if="idx > 0
                  && displayMessages[idx - 1]!.role !== msg.role
                  && msg.role !== 'tool'
                  && displayMessages[idx - 1]!.role !== 'tool'"
                class="speaker-divider"
              />

              <div v-if="msg.role === 'user'" class="msg msg-user">
                <div class="ui-label msg-label-user">You</div>
                <div v-if="msg.attachments?.length" class="message-attachments">
                  <template v-for="att in msg.attachments" :key="att.id">
                    <template v-if="att.type === 'image'">
                      <a v-if="!brokenImages.has(att.id)" :href="att.url" target="_blank" class="message-image">
                        <img :src="att.url" :alt="att.filename" @error="onImageError(att.id)" />
                      </a>
                      <div v-else class="image-expired ui-muted">Image expired</div>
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
                  class="attach-button ui-text-btn"
                  @click="openEntityPicker(msg.attachments!.find(a => a.type === 'image')!.id, msg.attachments!.find(a => a.type === 'image')!.filename)"
                >
                  <Link :size="14" />
                  Attach to entity
                </button>
              </div>

              <div v-else-if="msg.role === 'assistant'" class="msg msg-assistant">
                <div class="ui-label ui-label-accent msg-label">Quill</div>
                <div class="msg-content markdown-body" v-html="renderMarkdown(msg.content)" />
              </div>

              <div v-else-if="msg.role === 'tool'" class="msg msg-tool">
                <div class="tool-indicator">
                  <span class="tool-icon">~</span>
                  {{ msg.content }}<span v-if="msg.repeat" class="tool-repeat">×{{ msg.repeat }}</span>
                </div>
              </div>

              <div v-else-if="msg.role === 'proposal'" class="msg msg-proposal">
                <AiProposalCard :proposal-id="msg.proposalId!" />
              </div>

              <div v-else-if="msg.role === 'beat_change' && msg.beatChange" class="msg msg-beat-change">
                <AiBeatChangeCard :change="msg.beatChange" />
              </div>

              <div v-else-if="msg.role === 'error'" class="msg msg-error">
                <div class="msg-error-content ui-error">{{ msg.content }}</div>
              </div>
            </template>

            <div v-if="state.isStreaming" class="streaming-indicator">
              <span class="dot" /><span class="dot" /><span class="dot" />
              <span class="streaming-label">Quill is writing...</span>
            </div>
          </div>
        </div>

        <button
          v-if="!isNearBottom"
          type="button"
          class="scroll-bottom-btn"
          aria-label="Scroll to bottom"
          title="Scroll to bottom"
          @click="scrollToBottom('smooth')"
        >
          <ArrowDown :size="14" />
        </button>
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
        <div v-if="attachedActiveEntity" class="active-context-bar">
          <span class="active-context-label ui-muted">Context: {{ attachedActiveEntity.entityType }}/{{ attachedActiveEntity.entitySlug }}</span>
          <button class="active-context-dismiss" title="Omit current page context" @click="dismissActiveContext">
            <X :size="12" />
          </button>
        </div>
        <div class="chat-input-row">
          <textarea
            ref="inputRef"
            v-model="messageInput"
            class="chat-input"
            placeholder="Ask Quill anything…  @ mentions an entity"
            rows="1"
            @keydown="handleKeydown"
          />
          <button
            class="ui-text-btn attach-file-button"
            :disabled="state.isStreaming"
            title="Attach file"
            @click="fileInputRef?.click()"
          >
            <Paperclip :size="16" />
          </button>
          <button class="ui-btn-outline send-btn" aria-label="Send" :disabled="(!messageInput.trim() && !pendingFile) || state.isStreaming" @click="handleSend()">
            <Send :size="14" />
          </button>
        </div>
      </div>
    </aside>
  </Transition>

  <div v-if="showEntityPicker" class="entity-picker-overlay" @click.self="showEntityPicker = false">
    <div class="entity-picker">
      <h4 class="ui-section-heading">Attach image to entity</h4>
      <EntitySearch
        placeholder="Search or browse entities…"
        selection-hint="attach"
        @select="selectImageEntity"
        @close="showEntityPicker = false"
      />
    </div>
  </div>

  <EntityPickerPopover :visible="mentionPickerVisible" label="Mention an entity" @select="selectMention" @close="closeMentionPicker" />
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
  background: linear-gradient(180deg, var(--accent-line-strong), var(--accent-bg) 70%, transparent);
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
.header-label { display: inline-flex; align-items: center; gap: 5px; } /* text style from .ui-label */
.convo-switcher {
  background: none; border: none; padding: 0;
  color: var(--text-primary); font-size: 17px;
  font-family: var(--font-display);
  cursor: pointer; display: inline-flex;
  align-items: center; gap: 4px;
  transition: color var(--transition-fast);
}
.convo-switcher:hover { color: var(--accent); }
.convo-chevron { color: var(--text-muted); }
.new-convo-btn { position: absolute; right: 16px; top: 16px; font-size: 12px; }
.new-convo-btn:hover { color: var(--accent); }
.header-divider {
  position: absolute; bottom: 0;
  left: 10%; right: 10%;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--accent-line-strong), transparent);
}

.convo-dropdown { max-height: 200px; overflow-y: auto; padding: 0 12px; }
.convo-row { display: flex; align-items: center; } /* hairline from .ui-divider */
.convo-row:hover, .convo-row.active { background: linear-gradient(90deg, var(--accent-bg), transparent 85%); }
.convo-option {
  flex: 1; padding: 9px 8px; font-size: 14px;
  display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0;
  color: var(--text-secondary); background: none; border: none; text-align: left; cursor: pointer;
  font-family: var(--font-display);
  transition: color var(--transition-fast);
}
.convo-option-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.convo-provider-chip { font-family: var(--font-body); text-transform: capitalize; }
.convo-row:hover .convo-option { color: var(--text-primary); }
.convo-option.active { color: var(--accent); }
.convo-delete {
  background: none; border: none; color: var(--text-muted); padding: 6px 10px;
  cursor: pointer; display: flex; align-items: center; opacity: 0;
  transition: color var(--transition-fast), opacity var(--transition-fast);
}
.convo-row:hover .convo-delete { opacity: 1; }
.convo-delete:hover { color: var(--red); }

.chat-messages-wrap {
  flex: 1;
  min-height: 0;
  position: relative;
  display: flex;
  flex-direction: column;
}
.chat-messages { flex: 1; overflow-y: auto; padding: 16px 20px; }
.chat-messages-inner { display: flex; flex-direction: column; gap: 14px; }
.scroll-bottom-btn {
  position: absolute;
  right: 16px;
  bottom: 12px;
  z-index: 2;
  width: 30px;
  height: 30px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  background: var(--bg-secondary);
  border: 1px solid var(--accent-line-strong);
  color: var(--accent);
  cursor: pointer;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
  transition: background var(--transition-fast), transform var(--transition-fast);
}
.scroll-bottom-btn:hover { background: var(--accent-bg); transform: translateY(1px); }
.chat-empty {
  color: var(--text-muted); font-size: 13px; text-align: center; margin-top: 40px;
  font-family: var(--font-display);
}

/* Speaker divider */
.speaker-divider {
  height: 1px; margin: 2px 0;
  background: linear-gradient(90deg, transparent, var(--accent-line), transparent);
}

/* Messages */
.msg-user { text-align: right; }
.msg-assistant { text-align: left; }
.msg-tool { text-align: left; }
.msg-proposal { width: 100%; }
.msg-beat-change { width: 100%; }
.msg-error { text-align: left; }

.msg-label, .msg-label-user { margin-bottom: 6px; } /* text style from .ui-label */
.msg-content {
  font-size: 13px; line-height: 1.75;
  color: var(--text-secondary);
}
.msg-user .msg-content { color: var(--text-primary); }

.tool-indicator {
  display: flex; align-items: center; gap: 6px;
  font-size: 12px; color: var(--text-muted);
}
.tool-repeat { margin-left: 4px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.tool-icon { color: var(--accent); }

.msg-error-content { padding: 2px 0 2px 12px; line-height: 1.6; border-left: 1px solid var(--red); } /* text style from .ui-error */

.streaming-indicator {
  display: flex; gap: 5px; align-items: center;
}
.streaming-label {
  font-family: var(--font-display);
  font-size: 12px; color: var(--text-muted); margin-left: 4px;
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
  background: linear-gradient(90deg, var(--accent-line), transparent 60%);
}
.chat-input-row { display: flex; gap: 8px; align-items: flex-end; }
.chat-input {
  flex: 1; background: transparent;
  border: none; border-bottom: 1px solid var(--border); border-radius: 0;
  padding: 8px 0; color: var(--text-primary);
  font-size: 13px; resize: none; min-height: 36px; max-height: 120px;
  font-family: inherit;
}
.chat-input:focus {
  border-color: transparent; border-bottom-color: var(--accent); outline: none; box-shadow: none;
}
.chat-input::placeholder { color: var(--text-muted); }
.active-context-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px;
  margin-bottom: 6px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-subtle, var(--border));
  border-radius: var(--radius-sm);
  font-size: 11px;
}
.active-context-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.active-context-dismiss {
  background: none;
  border: none;
  padding: 2px;
  color: var(--text-muted);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}
.active-context-dismiss:hover { color: var(--text-primary); }
.send-btn { width: 34px; height: 34px; padding: 0; justify-content: center; flex-shrink: 0; } /* outline look from .ui-btn-outline */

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
  background: linear-gradient(90deg, var(--accent-line), transparent 50%);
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
  border-left: 2px solid var(--accent-line-strong);
  margin: 8px 0; padding: 3px 12px;
  color: var(--text-secondary); font-style: italic;
}
.markdown-body :deep(ul), .markdown-body :deep(ol) {
  margin: 4px 0 8px; padding-left: 18px;
}
.markdown-body :deep(li) { margin-bottom: 3px; }
.markdown-body :deep(li::marker) { color: var(--text-muted); }
.markdown-body :deep(code) {
  background: var(--bg-tertiary); padding: 1px 5px; border-radius: var(--radius-sm);
  font-size: 12px; color: var(--accent);
}
.markdown-body :deep(pre) {
  background: var(--bg-tertiary); padding: 10px 12px; border-radius: var(--radius-md);
  margin: 8px 0; overflow-x: auto;
}
.markdown-body :deep(pre code) { background: none; padding: 0; }
.markdown-body :deep(hr) {
  border: none; height: 1px; margin: 12px 0; background: linear-gradient(90deg, var(--accent-line), transparent 80%);
}

.file-preview {
  position: relative;
  display: inline-flex;
  align-items: flex-start;
  margin-bottom: 8px;
}
.file-preview-image {
  max-height: 80px;
  border-radius: var(--radius-md);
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
.attach-file-button { padding: 4px; } /* text button look from .ui-text-btn */
.attach-file-button:hover:not(:disabled) { color: var(--accent); }
.message-attachments {
  margin-bottom: 6px;
}
.message-image img {
  max-width: 100%;
  max-height: 200px;
  border-radius: var(--radius-md);
  cursor: pointer;
}
.message-image img:hover {
  opacity: 0.9;
}
.image-expired { font-style: italic; } /* text style from .ui-muted */
.file-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; }
.file-chip-preview { padding: 4px 0; }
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
.attach-button { margin-top: 6px; font-size: 12px; } /* text button look from .ui-text-btn */
.attach-button:hover { color: var(--accent); }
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
  border-radius: var(--radius-lg);
  padding: 4px 0 0;
  width: min(520px, 92vw);
  height: min(520px, 82vh);
  display: flex;
  flex-direction: column;
}
.entity-picker h4 { margin: 12px 16px 4px; } /* heading look from .ui-section-heading */
.entity-picker > .entity-search { flex: 1; min-height: 0; }
</style>
