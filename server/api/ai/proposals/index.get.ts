import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const { status, conversationId } = getQuery(event)

  return db.ai.listProposals({
    status: status as string | undefined,
    conversationId: conversationId ? Number(conversationId) : undefined,
  })
})
