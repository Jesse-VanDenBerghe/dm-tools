import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const { q } = getQuery(event)

  if (!q || typeof q !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required query parameter: q',
    })
  }

  return vault.search(q)
})
