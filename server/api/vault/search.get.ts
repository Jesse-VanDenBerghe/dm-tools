import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const { q } = getQuery(event)

  if (!q || typeof q !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required query parameter: q',
    })
  }

  return vault.search(q)
})
