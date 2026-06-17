import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const proposal = db.ai.getProposal(id)
  if (!proposal) {
    throw createError({ statusCode: 404, statusMessage: `Proposal not found: ${id}` })
  }
  return proposal
})
