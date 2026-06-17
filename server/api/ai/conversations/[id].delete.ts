import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const conversation = db.ai.getConversation(id)
  if (!conversation) {
    throw createError({ statusCode: 404, statusMessage: `Conversation not found: ${id}` })
  }

  db.ai.deleteConversation(id)
  return { success: true }
})
