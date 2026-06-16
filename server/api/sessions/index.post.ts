import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { vaultSessionSlug, phase } = body

  if (!vaultSessionSlug) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: vaultSessionSlug',
    })
  }

  return db.createSession({
    vaultSessionSlug,
    phase: phase ?? 'prep',
  })
})
