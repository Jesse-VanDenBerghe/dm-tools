import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const conversation = db.ai.getConversation(id)
  if (!conversation) {
    throw createError({ statusCode: 404, statusMessage: `Conversation not found: ${id}` })
  }

  if (body.label !== undefined) {
    db.ai.updateConversation(id, { label: body.label })
  }
  return db.ai.getConversation(id)
})
