# File Upload Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generalize the image-only upload pipeline to accept PDFs and text files (.txt, .md, .csv) so users can attach any supported file to a chat message and Claude CLI reads it directly.

**Architecture:** Widen the existing upload path -- same flow as images (save to disk, pass path in prompt, CLI reads it). The upload endpoint accepts more MIME types, the prompt builder formats context by file category, and the frontend shows type-aware previews. No new dependencies.

**Tech Stack:** Nuxt 3, Vue 3, Vitest, Lucide icons

---

### Task 1: Extend uploadManager MIME mappings

**Files:**
- Modify: `server/utils/uploadManager.ts:1-15` (MIME maps)
- Modify: `test/server/utils/uploadManager.spec.ts` (add test cases)

- [ ] **Step 1: Write failing tests for new MIME types**

Add these test cases to `test/server/utils/uploadManager.spec.ts` inside the existing `describe('save')` block:

```typescript
it('saves a PDF file with correct extension', () => {
  const buffer = Buffer.from('fake-pdf-data')
  const result = manager.save(buffer, 'rulebook.pdf', 'application/pdf')
  expect(result.filename).toBe('rulebook.pdf')
  expect(existsSync(join(tempDir, `${result.id}.pdf`))).toBe(true)
})

it('saves a text file with correct extension', () => {
  const buffer = Buffer.from('some notes')
  const result = manager.save(buffer, 'notes.txt', 'text/plain')
  expect(result.filename).toBe('notes.txt')
  expect(existsSync(join(tempDir, `${result.id}.txt`))).toBe(true)
})

it('saves a markdown file with correct extension', () => {
  const buffer = Buffer.from('# Homebrew')
  const result = manager.save(buffer, 'homebrew.md', 'text/markdown')
  expect(result.filename).toBe('homebrew.md')
  expect(existsSync(join(tempDir, `${result.id}.md`))).toBe(true)
})

it('saves a CSV file with correct extension', () => {
  const buffer = Buffer.from('name,hp\nGoblin,7')
  const result = manager.save(buffer, 'encounters.csv', 'text/csv')
  expect(result.filename).toBe('encounters.csv')
  expect(existsSync(join(tempDir, `${result.id}.csv`))).toBe(true)
})
```

Add a test inside the existing `describe('resolve')` block:

```typescript
it('resolves a PDF with correct MIME type', () => {
  const buffer = Buffer.from('pdf-data')
  const { id } = manager.save(buffer, 'doc.pdf', 'application/pdf')
  const resolved = manager.resolve(id)
  expect(resolved).not.toBeNull()
  expect(resolved!.mimeType).toBe('application/pdf')
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run test/server/utils/uploadManager.spec.ts`
Expected: New PDF/text tests fail because MIME-to-extension mappings don't exist yet, so files get `.bin` extension and resolve returns `application/octet-stream`.

- [ ] **Step 3: Add MIME mappings for new file types**

In `server/utils/uploadManager.ts`, replace the `MIME_TO_EXT` and `EXT_TO_MIME` definitions:

```typescript
const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpeg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/markdown': '.md',
  'text/csv': '.csv',
}

const EXT_TO_MIME: Record<string, string> = Object.fromEntries(
  Object.entries(MIME_TO_EXT).map(([mime, ext]) => [ext, mime]),
)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run test/server/utils/uploadManager.spec.ts`
Expected: All tests pass, including the new ones.

- [ ] **Step 5: Commit**

```bash
git add server/utils/uploadManager.ts test/server/utils/uploadManager.spec.ts
git commit -m "feat: add PDF and text MIME mappings to uploadManager"
```

---

### Task 2: Generalize the upload API endpoint

**Files:**
- Modify: `server/api/ai/upload.post.ts:1-32`

- [ ] **Step 1: Update the upload endpoint to accept all file types**

Replace the entire contents of `server/api/ai/upload.post.ts`:

```typescript
import { createError, readMultipartFormData } from 'h3'
import { createUploadManager } from '~/server/utils/uploadManager'
import { join } from 'path'

const ALLOWED_TYPES = [
  'image/png', 'image/jpeg', 'image/webp', 'image/gif',
  'application/pdf',
  'text/plain', 'text/markdown', 'text/csv',
]

const dataDir = process.env.DATA_DIR || 'data'
const uploadManager = createUploadManager(join(dataDir, 'tmp', 'uploads'))

export { uploadManager }

export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  const filePart = parts?.find(p => p.name === 'file') || parts?.find(p => p.name === 'image')

  if (!filePart || !filePart.data || !filePart.type || !filePart.filename) {
    throw createError({ statusCode: 400, statusMessage: 'Missing file' })
  }

  if (!ALLOWED_TYPES.includes(filePart.type)) {
    throw createError({ statusCode: 400, statusMessage: `Invalid file type: ${filePart.type}. Allowed: ${ALLOWED_TYPES.join(', ')}` })
  }

  uploadManager.cleanup(24 * 60 * 60 * 1000)

  return uploadManager.save(filePart.data, filePart.filename, filePart.type)
})
```

Key changes:
- `ALLOWED_TYPES` includes PDF and text MIME types
- Looks for multipart field named `file` first, falls back to `image` for backward compat
- `MAX_SIZE` check removed entirely
- Error message says "Missing file" instead of "Missing image file"

- [ ] **Step 2: Verify the dev server starts without errors**

Run: `npx nuxi typecheck` (or start the dev server briefly)
Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add server/api/ai/upload.post.ts
git commit -m "feat: generalize upload endpoint to accept PDF and text files"
```

---

### Task 3: Update prompt builder for file-type-aware context

**Files:**
- Modify: `server/utils/aiSessionManager.ts:84-101` (buildPrompt function)
- Modify: `server/api/ai/chat.post.ts:1-52`

- [ ] **Step 1: Add a file category helper and update buildPrompt**

In `server/utils/aiSessionManager.ts`, replace the `buildPrompt` function (lines 84-101):

```typescript
export type FileCategory = 'image' | 'pdf' | 'text'

export function getFileCategory(mimeType: string): FileCategory {
  if (mimeType.startsWith('image/')) return 'image'
  if (mimeType === 'application/pdf') return 'pdf'
  return 'text'
}

export function buildPrompt(opts: {
  templateId?: string
  userInput: string
  campaignName: string
  fileContext?: { id: string; filename: string; path: string; type: FileCategory }
}): string {
  const tplId = opts.templateId || 'freeform'
  const tpl = loadTemplate(tplId, PROMPTS_DIR)
  let prompt = populateTemplate(tpl.body, {
    campaign_name: opts.campaignName,
    user_input: opts.userInput,
  })
  prompt += `\n\nIMPORTANT: When writing wikilinks in entity bodies or frontmatter, always use the entity's display name, NOT the slug. For example, write [[Mother Tusk]] not [[mother-tusk]], and [[Icewind Dale]] not [[icewind-dale]]. The slug field is only used for API routing -- wikilinks must use the human-readable name to match the filename in the vault.`
  if (opts.fileContext) {
    const { id, filename, path, type } = opts.fileContext
    if (type === 'image') {
      prompt += `\n\n[Attached image: "${filename}" at ${path} (upload ID: ${id}). You can reference this ID in attachImage.sourceId when proposing entity updates.]`
    } else if (type === 'pdf') {
      prompt += `\n\n[Attached PDF: "${filename}" at ${path} (upload ID: ${id}). Read this file to answer the user's question.]`
    } else {
      prompt += `\n\n[Attached file: "${filename}" at ${path} (upload ID: ${id}). Read this file to answer the user's question.]`
    }
  }
  return prompt
}
```

- [ ] **Step 2: Update chat.post.ts to use fileId and fileContext**

Replace the contents of `server/api/ai/chat.post.ts`:

```typescript
import type { Database } from '~/server/utils/db'
import type { Campaign } from '~/server/utils/appDb'
import { startSession, getActiveSession, buildPrompt, sendSessionMessage, getFileCategory } from '~/server/utils/aiSessionManager'
import { uploadManager } from '~/server/api/ai/upload.post'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const campaign = event.context.campaign as Campaign
  const body = await readBody(event)
  const { conversationId, message, templateId, fileId, imageId } = body

  if (!conversationId || !message) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required fields: conversationId, message' })
  }

  const conversation = db.ai.getConversation(conversationId)
  if (!conversation) {
    throw createError({ statusCode: 404, statusMessage: `Conversation not found: ${conversationId}` })
  }

  let active = getActiveSession(campaign.slug)

  if (!active || active.conversationId !== conversationId) {
    active = startSession({
      campaignSlug: campaign.slug,
      conversationId,
      resumeSessionId: conversation.cliSessionId || undefined,
    })
  }

  let fileContext: { id: string; filename: string; path: string; type: 'image' | 'pdf' | 'text' } | undefined

  const uploadId = fileId || imageId
  if (uploadId) {
    const resolved = uploadManager.resolve(uploadId)
    if (!resolved) {
      throw createError({ statusCode: 400, statusMessage: 'File not found or expired' })
    }
    fileContext = {
      id: uploadId,
      filename: resolved.path.split('/').pop() || 'file',
      path: resolved.path,
      type: getFileCategory(resolved.mimeType),
    }
  }

  const prompt = buildPrompt({
    templateId,
    userInput: message,
    campaignName: campaign.name,
    fileContext,
  })

  sendSessionMessage(active, prompt)
  db.ai.touchConversation(conversationId)

  return { success: true }
})
```

Key changes:
- Imports `getFileCategory` from aiSessionManager
- Reads `fileId` from body, falls back to `imageId`
- Uses `getFileCategory()` to determine the type from MIME
- Passes `fileContext` instead of `imageContext`

- [ ] **Step 3: Run type check**

Run: `npx nuxi typecheck`
Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add server/utils/aiSessionManager.ts server/api/ai/chat.post.ts
git commit -m "feat: file-type-aware prompt context for PDF and text uploads"
```

---

### Task 4: Update the composable (useAiChat)

**Files:**
- Modify: `composables/useAiChat.ts`

- [ ] **Step 1: Update types and rename image functions to file functions**

Replace the full contents of `composables/useAiChat.ts`:

```typescript
interface Attachment {
  id: string
  filename: string
  url: string
  type: 'image' | 'pdf' | 'text'
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'tool' | 'proposal' | 'error'
  content: string
  tool?: string
  args?: Record<string, unknown>
  proposalId?: number
  attachments?: Attachment[]
  timestamp: number
}

interface AiChatState {
  isOpen: boolean
  activeConversationId: number | null
  conversations: Array<{ id: number; label: string; cliSessionId: string; lastUsedAt: string }>
  messages: ChatMessage[]
  isStreaming: boolean
  reviewingProposalId: number | null
  needsScroll: boolean
}

function getAttachmentType(mimeType: string): Attachment['type'] {
  if (mimeType.startsWith('image/')) return 'image'
  if (mimeType === 'application/pdf') return 'pdf'
  return 'text'
}

function parseAttachmentFromHistory(content: string): { cleanContent: string; attachment?: Attachment } {
  const imageMatch = content.match(/\n\n\[Attached image: "([^"]+)" at [^\]]*\(upload ID: ([^)]+)\)\.[^\]]*\]$/)
  if (imageMatch) {
    const [, filename, uploadId] = imageMatch
    return {
      cleanContent: content.slice(0, imageMatch.index),
      attachment: { id: uploadId, filename, url: `/api/ai/upload/${uploadId}`, type: 'image' },
    }
  }

  const pdfMatch = content.match(/\n\n\[Attached PDF: "([^"]+)" at [^\]]*\(upload ID: ([^)]+)\)\.[^\]]*\]$/)
  if (pdfMatch) {
    const [, filename, uploadId] = pdfMatch
    return {
      cleanContent: content.slice(0, pdfMatch.index),
      attachment: { id: uploadId, filename, url: `/api/ai/upload/${uploadId}`, type: 'pdf' },
    }
  }

  const fileMatch = content.match(/\n\n\[Attached file: "([^"]+)" at [^\]]*\(upload ID: ([^)]+)\)\.[^\]]*\]$/)
  if (fileMatch) {
    const [, filename, uploadId] = fileMatch
    return {
      cleanContent: content.slice(0, fileMatch.index),
      attachment: { id: uploadId, filename, url: `/api/ai/upload/${uploadId}`, type: 'text' },
    }
  }

  return { cleanContent: content }
}

export function useAiChat() {
  const state = useState<AiChatState>('aiChat', () => ({
    isOpen: false,
    activeConversationId: null,
    conversations: [],
    messages: [],
    isStreaming: false,
    reviewingProposalId: null,
    needsScroll: false,
  }))

  const api = useApi()

  async function loadHistory(conversationId: number) {
    try {
      const history = await api.get<Array<{
        role: string
        content: string
        tool?: string
        args?: Record<string, unknown>
        proposalId?: number
        timestamp?: string
      }>>(`/api/ai/conversations/${conversationId}/history`)

      state.value.messages = history.map((msg, i) => {
        let content = msg.content
        let attachments: Attachment[] | undefined

        if (msg.role === 'user') {
          const parsed = parseAttachmentFromHistory(content)
          content = parsed.cleanContent
          if (parsed.attachment) {
            attachments = [parsed.attachment]
          }
        }

        return {
          id: `history-${i}-${msg.timestamp || i}`,
          role: msg.role as ChatMessage['role'],
          content,
          tool: msg.tool,
          args: msg.args,
          proposalId: msg.proposalId,
          attachments,
          timestamp: msg.timestamp ? new Date(msg.timestamp).getTime() : i,
        }
      })
    } catch {
      state.value.messages = []
    }
    state.value.needsScroll = true
  }

  async function loadConversations() {
    state.value.conversations = await api.get('/api/ai/conversations')
    if (!state.value.activeConversationId && state.value.conversations.length > 0) {
      const mostRecent = state.value.conversations[0]
      state.value.activeConversationId = mostRecent.id
      await loadHistory(mostRecent.id)
    } else if (state.value.activeConversationId) {
      await loadHistory(state.value.activeConversationId)
    }
  }

  async function createConversation(label: string) {
    const convo = await api.post<{ id: number; label: string; cliSessionId: string; lastUsedAt: string }>('/api/ai/conversations', { label })
    state.value.conversations.unshift(convo)
    state.value.activeConversationId = convo.id
    state.value.messages = []
  }

  async function switchConversation(id: number) {
    state.value.activeConversationId = id
    await loadHistory(id)
  }

  async function deleteConversation(id: number) {
    await api.del(`/api/ai/conversations/${id}`)
    state.value.conversations = state.value.conversations.filter(c => c.id !== id)
    if (state.value.activeConversationId === id) {
      const next = state.value.conversations[0] ?? null
      state.value.activeConversationId = next?.id ?? null
      state.value.messages = []
      if (next) await loadHistory(next.id)
    }
  }

  async function uploadFile(file: File): Promise<{ id: string; filename: string }> {
    const formData = new FormData()
    formData.append('file', file)
    const result = await $fetch<{ id: string; filename: string }>('/api/ai/upload', {
      method: 'POST',
      body: formData,
    })
    return result
  }

  async function sendMessage(message: string, templateId?: string, file?: File) {
    if (!state.value.activeConversationId) return

    let fileId: string | undefined
    let messageAttachments: Attachment[] | undefined

    if (file) {
      try {
        const uploaded = await uploadFile(file)
        fileId = uploaded.id
        messageAttachments = [{
          id: uploaded.id,
          filename: uploaded.filename,
          url: `/api/ai/upload/${uploaded.id}`,
          type: getAttachmentType(file.type),
        }]
      } catch (err) {
        state.value.messages.push({
          id: `error-${Date.now()}`,
          role: 'error',
          content: `Failed to upload file: ${err instanceof Error ? err.message : 'Unknown error'}`,
          timestamp: Date.now(),
        })
        return
      }
    }

    state.value.messages.push({
      id: `user-${Date.now()}`,
      role: 'user',
      content: message,
      attachments: messageAttachments,
      timestamp: Date.now(),
    })

    state.value.isStreaming = true

    try {
      await api.post('/api/ai/chat', {
        conversationId: state.value.activeConversationId,
        message,
        templateId,
        fileId,
      })
    } catch (err) {
      state.value.isStreaming = false
      state.value.messages.push({
        id: `error-${Date.now()}`,
        role: 'error',
        content: `Failed to send: ${err instanceof Error ? err.message : 'Unknown error'}. Is the Claude CLI available?`,
        timestamp: Date.now(),
      })
      return
    }

    const eventSource = new EventSource('/api/ai/chat/stream')
    let currentAssistantMsg: ChatMessage | null = null

    eventSource.onmessage = (e) => {
      const event = JSON.parse(e.data)

      if (event.type === 'text') {
        if (!currentAssistantMsg) {
          currentAssistantMsg = {
            id: `assistant-${Date.now()}`,
            role: 'assistant',
            content: '',
            timestamp: Date.now(),
          }
          state.value.messages.push(currentAssistantMsg)
        }
        currentAssistantMsg.content += event.content
      }

      if (event.type === 'tool_call') {
        currentAssistantMsg = null
        state.value.messages.push({
          id: `tool-${Date.now()}`,
          role: 'tool',
          content: `Using ${event.tool}`,
          tool: event.tool,
          args: event.args,
          timestamp: Date.now(),
        })
      }

      if (event.type === 'proposal') {
        currentAssistantMsg = null
        state.value.messages.push({
          id: `proposal-${Date.now()}`,
          role: 'proposal',
          content: '',
          proposalId: event.proposalId,
          timestamp: Date.now(),
        })
      }

      if (event.type === 'error') {
        state.value.messages.push({
          id: `error-${Date.now()}`,
          role: 'error',
          content: event.message || 'An error occurred',
          timestamp: Date.now(),
        })
      }

      if (event.type === 'done' || event.type === 'error') {
        state.value.isStreaming = false
        currentAssistantMsg = null
        eventSource.close()
      }
    }

    eventSource.onerror = () => {
      state.value.isStreaming = false
      state.value.messages.push({
        id: `error-${Date.now()}`,
        role: 'error',
        content: 'Connection lost. The AI session may have ended.',
        timestamp: Date.now(),
      })
      eventSource.close()
    }
  }

  function toggle() {
    state.value.isOpen = !state.value.isOpen
  }

  function openProposalReview(proposalId: number) {
    state.value.reviewingProposalId = proposalId
  }

  function closeProposalReview() {
    state.value.reviewingProposalId = null
  }

  return {
    state,
    loadConversations,
    createConversation,
    switchConversation,
    deleteConversation,
    sendMessage,
    uploadFile,
    toggle,
    openProposalReview,
    closeProposalReview,
  }
}
```

Key changes:
- New `Attachment` interface with `type` field replaces inline image type
- `ChatMessage.images` becomes `ChatMessage.attachments`
- `uploadImage()` becomes `uploadFile()`, posts as `file` field
- `parseAttachmentFromHistory()` extracts all three attachment patterns
- `getAttachmentType()` maps MIME to category on the frontend
- `sendMessage` takes `file?: File` instead of `image?: File`, sends `fileId`

- [ ] **Step 2: Run type check**

Run: `npx nuxi typecheck`
Expected: Type errors in `AiChatPanel.vue` referencing `msg.images` -- this is expected and will be fixed in the next task.

- [ ] **Step 3: Commit**

```bash
git add composables/useAiChat.ts
git commit -m "feat: generalize useAiChat composable for multi-file-type uploads"
```

---

### Task 5: Update the chat panel UI

**Files:**
- Modify: `components/AiChatPanel.vue`

- [ ] **Step 1: Update script section for file support**

In `components/AiChatPanel.vue`, replace the `<script setup>` block:

```vue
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
```

Key changes from original:
- Import `Paperclip` instead of `ImagePlus`, plus `FileText` and `FileSpreadsheet` icons
- `pendingImage` / `pendingImageUrl` renamed to `pendingFile` / `pendingFileUrl`
- `onImageSelect` renamed to `onFileSelect`; only creates object URL for images
- `clearPendingImage` renamed to `clearPendingFile`
- Added `isImageFile()` and `formatFileSize()` helpers

- [ ] **Step 2: Update template section**

Replace the `<template>` block:

```vue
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
```

Key changes:
- `msg.images` references become `msg.attachments`
- Image attachments render as thumbnails (unchanged behavior)
- Non-image attachments render as `file-chip` with icon + filename
- "Attach to entity" button only shows for image attachments
- File input `accept` includes all supported types plus extensions as fallback
- Preview area: images get thumbnail, non-images get a file chip with size
- `ImagePlus` button replaced by `Paperclip` button with class `attach-file-button`

- [ ] **Step 3: Update scoped styles**

Replace the `image-preview` and `image-button` CSS classes in the `<style scoped>` block. Find and replace this section (starting from `.image-preview` through `.image-expired`):

Replace `.image-preview` block:
```css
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
```

Replace `.image-button` block:
```css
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
```

Replace `.message-images` block:
```css
.message-attachments {
  margin-bottom: 6px;
}
```

Keep `.message-image img` and `.message-image img:hover` unchanged. Add new file-chip styles:

```css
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
```

- [ ] **Step 4: Start dev server and test in browser**

Run: `npx nuxi dev`

Test the following:
1. Open the AI chat panel
2. Click the paperclip icon -- verify the file picker shows all accepted types
3. Select a PDF -- verify the file chip preview shows (icon + filename + size)
4. Select an image -- verify the thumbnail preview still works
5. Select a .txt or .csv -- verify the file chip preview shows
6. Send a message with a PDF attached -- verify the file chip appears in the message bubble
7. Send a message with an image -- verify the thumbnail still renders in the message bubble
8. Verify the "Attach to entity" button only appears on image attachments

- [ ] **Step 5: Commit**

```bash
git add components/AiChatPanel.vue
git commit -m "feat: update chat UI for multi-file-type uploads"
```

---

### Task 6: Run all tests and verify

**Files:** None (verification only)

- [ ] **Step 1: Run the full test suite**

Run: `npx vitest run`
Expected: All tests pass.

- [ ] **Step 2: Run type check**

Run: `npx nuxi typecheck`
Expected: No type errors.

- [ ] **Step 3: Final commit (if any fixes were needed)**

Only if fixes were required in the previous steps.
