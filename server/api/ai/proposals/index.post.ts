import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { conversationId, entityType, slug, changes, reasoning } = body

  if (!entityType || !slug || !changes) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required fields: entityType, slug, changes' })
  }

  const proposal = db.ai.createProposal({
    conversationId: conversationId ?? 0,
    entityType,
    slug,
    changes: typeof changes === 'string' ? changes : JSON.stringify(changes),
    reasoning: reasoning ?? '',
  })
  return proposal
})
