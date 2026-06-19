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

const READ_ONLY_TOOLS = new Set([
  'read_entity', 'search_entities', 'list_entities',
  'list_sessions', 'list_session_scenes', 'get_session_suggestions',
  'list_threads', 'get_thread_scenes', 'get_scene_threads',
])

function isMutatingTool(toolName: string): boolean {
  return !READ_ONLY_TOOLS.has(toolName)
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
        content: `Failed to send: ${err instanceof Error ? err.message : 'Unknown error'}. Is the AI backend available?`,
        timestamp: Date.now(),
      })
      return
    }

    const eventSource = new EventSource('/api/ai/chat/stream')
    let currentAssistantMsg: ChatMessage | null = null
    let hasMutated = false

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
        hasMutated = hasMutated || isMutatingTool(event.tool)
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
        if (hasMutated) notifyDataChanged()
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

  function onDataChanged(cb: () => void) {
    if (import.meta.server) return
    const handler = () => cb()
    window.addEventListener('dm-data-changed', handler)
    onUnmounted(() => window.removeEventListener('dm-data-changed', handler))
  }

  function notifyDataChanged() {
    if (import.meta.server) return
    window.dispatchEvent(new Event('dm-data-changed'))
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
    onDataChanged,
    notifyDataChanged,
  }
}
