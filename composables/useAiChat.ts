interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'tool' | 'proposal' | 'error'
  content: string
  tool?: string
  args?: Record<string, unknown>
  proposalId?: number
  timestamp: number
}

interface AiChatState {
  isOpen: boolean
  activeConversationId: number | null
  conversations: Array<{ id: number; label: string; cliSessionId: string; lastUsedAt: string }>
  messages: ChatMessage[]
  isStreaming: boolean
  reviewingProposalId: number | null
}

const messageCache = new Map<number, ChatMessage[]>()

export function useAiChat() {
  const state = useState<AiChatState>('aiChat', () => ({
    isOpen: false,
    activeConversationId: null,
    conversations: [],
    messages: [],
    isStreaming: false,
    reviewingProposalId: null,
  }))

  const api = useApi()

  function cacheMessages() {
    if (state.value.activeConversationId && state.value.messages.length > 0) {
      messageCache.set(state.value.activeConversationId, [...state.value.messages])
    }
  }

  function restoreMessages(conversationId: number) {
    state.value.messages = messageCache.get(conversationId) ?? []
  }

  async function loadConversations() {
    state.value.conversations = await api.get('/api/ai/conversations')
  }

  async function createConversation(label: string) {
    const convo = await api.post<{ id: number; label: string; cliSessionId: string; lastUsedAt: string }>('/api/ai/conversations', { label })
    state.value.conversations.unshift(convo)
    cacheMessages()
    state.value.activeConversationId = convo.id
    state.value.messages = []
  }

  function switchConversation(id: number) {
    cacheMessages()
    state.value.activeConversationId = id
    restoreMessages(id)
  }

  async function sendMessage(message: string, templateId?: string) {
    if (!state.value.activeConversationId) return

    state.value.messages.push({
      id: `user-${Date.now()}`,
      role: 'user',
      content: message,
      timestamp: Date.now(),
    })

    state.value.isStreaming = true

    try {
      await api.post('/api/ai/chat', {
        conversationId: state.value.activeConversationId,
        message,
        templateId,
      })
    } catch (err) {
      state.value.isStreaming = false
      state.value.messages.push({
        id: `error-${Date.now()}`,
        role: 'error',
        content: `Failed to send: ${err instanceof Error ? err.message : 'Unknown error'}. Is the Claude CLI available?`,
        timestamp: Date.now(),
      })
      cacheMessages()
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
        cacheMessages()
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
      cacheMessages()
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
    sendMessage,
    toggle,
    openProposalReview,
    closeProposalReview,
  }
}
