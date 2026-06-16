import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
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
