import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!

  try {
    await vault.deleteEntity(type, slug)
    return { success: true }
  } catch {
    throw createError({
      statusCode: 404,
      statusMessage: `Entity not found: ${type}/${slug}`,
    })
  }
})
