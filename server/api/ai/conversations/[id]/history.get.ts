import type { Database } from '~/server/utils/db'
import { loadCliHistory } from '~/server/utils/cliHistory'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const conversation = db.ai.getConversation(id)
  if (!conversation) {
    throw createError({ statusCode: 404, statusMessage: `Conversation not found: ${id}` })
  }

  if (conversation.provider === 'agy') {
    return db.ai.listMessages(conversation.id)
  }

  if (!conversation.cliSessionId) {
    return []
  }

  return loadCliHistory(conversation.cliSessionId)
})
